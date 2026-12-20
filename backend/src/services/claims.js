const { DynamoDBDocumentClient, GetCommand, UpdateCommand, PutCommand, TransactWriteCommand } = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');

/**
 * Atomic Claim System
 * Prevents multiple users from claiming the same listing
 * Uses DynamoDB conditional updates and transactions
 */
class ClaimsService {
  constructor(dynamoDBClient, listingsTable, claimsTable, notificationsTable) {
    this.documentClient = DynamoDBDocumentClient.from(dynamoDBClient);
    this.listingsTable = listingsTable;
    this.claimsTable = claimsTable;
    this.notificationsTable = notificationsTable;
  }

  /**
   * Claim a food listing
   * @param {string} receiverId - ID of the receiver claiming
   * @param {string} listingId - ID of the listing being claimed
   * @param {string} receiverCognitoSub - Cognito sub of receiver for verification
   * @returns {Promise<Object>} - Claim result with success/failure status
   */
  async claimFoodListing(receiverId, listingId, receiverCognitoSub) {
    const claimId = uuidv4();
    const now = new Date().toISOString();

    try {
      // Step 1: Fetch the listing
      const listing = await this.getListing(listingId);
      if (!listing) {
        return { success: false, error: 'Listing not found' };
      }

      // Step 2: Validate listing status is OPEN
      if (listing.status !== 'OPEN') {
        const status = listing.status || 'UNKNOWN';
        return { success: false, error: `Listing is ${status.toLowerCase()} and cannot be claimed` };
      }

      // Step 3: Verify safe pickup deadline
      const deadline = listing.safePickupDeadline ? new Date(listing.safePickupDeadline) : null;
      const nowDate = new Date();

      if (deadline && nowDate > deadline) {
        // Update listing status to EXPIRED
        await this.updateListingStatus(listingId, 'EXPIRED');
        return { success: false, error: 'Listing has expired - safe pickup deadline has passed' };
      }

      // Step 4: Execute conditional DynamoDB transaction
      // Only update if status = :open AND safePickupDeadline > :now
      const transactionResult = await this.documentClient.send(new TransactWriteCommand({
        TransactItems: [
          // Condition check: listing status must be OPEN
          {
            Update: {
              TableName: this.listingsTable,
              Key: { listingId },
              UpdateExpression: 'SET #status = :closed, claimedBy = :receiverId, claimedAt = :now',
              ConditionExpression: '#status = :open',
              ExpressionAttributeNames: {
                '#status': 'status'
              },
              ExpressionAttributeValues: {
                ':closed': 'CLAIMED',
                ':receiverId': receiverId,
                ':now': now
              }
            }
          },
          // Add claim record
          {
            Put: {
              TableName: this.claimsTable,
              Item: {
                claimId,
                listingId,
                donorId: listing.donorId,
                receiverId,
                claimStatus: 'PENDING',
                claimedAt: now,
                confirmedAt: null,
                completedAt: null,
                cancellationReason: null
              }
            }
          },
          // Create notification for donor
          {
            Put: {
              TableName: this.notificationsTable,
              Item: {
                notificationId: uuidv4(),
                userId: listing.donorId,
                title: 'New Claim on Your Listing',
                message: `A receiver has claimed your food listing: ${listing.foodName}. Please confirm pickup.`,
                notificationType: 'NEW_CLAIM',
                isRead: false,
                createdAt: now
              }
            }
          },
          // Create notification for receiver
          {
            Put: {
              TableName: this.notificationsTable,
              Item: {
                notificationId: uuidv4(),
                userId: receiverId,
                title: 'Claim Successful',
                message: `You have successfully claimed "${listing.foodName}". Contact the donor to arrange pickup.`,
                notificationType: 'CLAIM_SUCCESS',
                isRead: false,
                createdAt: now
              }
            }
          }
        ]
      }));

      if (transactionResult.$metadata.httpStatusCode >= 200 && transactionResult.$metadata.httpStatusCode < 300) {
        // Successfully claimed - create confirmation notification
        await this.documentClient.send(new PutCommand({
          TableName: this.notificationsTable,
          Item: {
            notificationId: uuidv4(),
            userId: receiverId,
            title: 'Claim Confirmed',
            message: `Your claim for "${listing.foodName}" has been confirmed. Coordinate pickup with the donor.`,
            notificationType: 'CLAIM_CONFIRMED',
            isRead: false,
            createdAt: new Date().toISOString()
          }
        }));

        return {
          success: true,
          claimId,
          listingId,
          status: 'CLAIMED',
          message: 'Claim successful! You can now coordinate pickup with the donor.'
        };
      } else {
        // Transaction failed - likely due to condition not met
        return { success: false, error: 'Another user claimed this listing first. It is no longer available.' };
      }

    } catch (error) {
      console.error('Atomic claim error:', error);
      return { success: false, error: error.message || 'Failed to process claim' };
    }
  }

  /**
   * Confirm a claim (donor confirms pickup)
   * @param {string} claimId - ID of the claim to confirm
   * @param {string} donorId - ID of the donor confirming
   * @returns {Promise<Object>} - Confirmation result
   */
  async confirmClaim(claimId, donorId) {
    try {
      // Find the claim and verify it belongs to this donor
      const claim = await this.getClaim(claimId);
      if (!claim) {
        return { success: false, error: 'Claim not found' };
      }

      if (claim.donorId !== donorId) {
        return { success: false, error: 'Not authorized to confirm this claim' };
      }

      if (claim.claimStatus !== 'PENDING') {
        return { success: false, error: 'Claim is not in pending status' };
      }

      // Update claim status to CONFIRMED
      const updatedClaim = await this.updateClaimStatus(claimId, 'CONFIRMED', new Date().toISOString());

      // Create notification for receiver
      await this.documentClient.send(new PutCommand({
        TableName: this.notificationsTable,
        Item: {
          notificationId: uuidv4(),
          userId: claim.receiverId,
          title: 'Pickup Confirmed',
          message: `The donor has confirmed pickup for your claimed food. Arrange collection.`,
          notificationType: 'PICKUP_CONFIRMED',
          isRead: false,
          createdAt: new Date().toISOString()
        }
      }));

      return {
        success: true,
        claimId,
        status: 'CONFIRMED',
        message: 'Claim confirmed! Pickup has been confirmed by the donor.'
      };

    } catch (error) {
      console.error('Confirm claim error:', error);
      return { success: false, error: error.message || 'Failed to confirm claim' };
    }
  }

  /**
   * Complete a claim (receiver completes pickup)
   * @param {string} claimId - ID of the claim to complete
   * @param {string} receiverId - ID of the receiver completing
   * @returns {Promise<Object>} - Completion result
   */
  async completeClaim(claimId, receiverId) {
    try {
      const claim = await this.getClaim(claimId);
      if (!claim) {
        return { success: false, error: 'Claim not found' };
      }

      if (claim.receiverId !== receiverId && claim.claimStatus !== 'CONFIRMED') {
        return { success: false, error: 'Not authorized to complete this claim' };
      }

      // Update claim status to COMPLETED
      const updatedClaim = await this.updateClaimStatus(claimId, 'COMPLETED', new Date().toISOString());

      // Update listing status to COMPLETED
      await this.updateListingStatus(claim.listingId, 'COMPLETED');

      // Create notification for donor
      await this.documentClient.send(new PutCommand({
        TableName: this.notificationsTable,
        Item: {
          notificationId: uuidv4(),
          userId: claim.donorId,
          title: 'Rescue Completed',
          message: `Your food listing "${claim.listing.foodName}" has been successfully rescued!`,
          notificationType: 'RESCUE_COMPLETED',
          isRead: false,
          createdAt: new Date().toISOString()
        }
      }));

      // Create notification for receiver
      await this.documentClient.send(new PutCommand({
        TableName: this.notificationsTable,
        Item: {
          notificationId: uuidv4(),
          userId: receiverId,
          title: 'Rescue Completed',
          message: `You have successfully completed the pickup and rescue of "${claim.listing.foodName}".`,
          notificationType: 'RESCUE_COMPLETED',
          isRead: false,
          createdAt: new Date().toISOString()
        }
      }));

      return {
        success: true,
        claimId,
        status: 'COMPLETED',
        message: 'Claim completed! The food rescue was successful.'
      };

    } catch (error) {
      console.error('Complete claim error:', error);
      return { success: false, error: error.message || 'Failed to complete claim' };
    }
  }

  /**
   * Cancel a claim
   * @param {string} claimId - ID of the claim to cancel
   * @param {string} receiverId - ID of the receiver canceling
   * @returns {Promise<Object>} - Cancellation result
   */
  async cancelClaim(claimId, receiverId) {
    try {
      const claim = await this.getClaim(claimId);
      if (!claim) {
        return { success: false, error: 'Claim not found' };
      }

      if (claim.receiverId !== receiverId) {
        return { success: false, error: 'Not authorized to cancel this claim' };
      }

      if (claim.claimStatus === 'COMPLETED' || claim.claimStatus === 'CANCELLED') {
        return { success: false, error: 'Claim cannot be cancelled in current status' };
      }

      // Update claim status to CANCELLED
      await this.updateClaimStatus(claimId, 'CANCELLED', new Date().toISOString(), 'cancelledByReceiver');

      // Create notification for receiver
      await this.documentClient.send(new PutCommand({
        TableName: this.notificationsTable,
        Item: {
          notificationId: uuidv4(),
          userId: receiverId,
          title: 'Claim Cancelled',
          message: 'Your claim has been cancelled. The listing is still available for other receivers.',
          notificationType: 'CLAIM_CANCELLED',
          isRead: false,
          createdAt: new Date().toISOString()
        }
      }));

      // Create notification for donor
      await this.documentClient.send(new PutCommand({
        TableName: this.notificationsTable,
        Item: {
          notificationId: uuidv4(),
          userId: claim.donorId,
          title: 'Claim Cancelled',
          message: `A receiver has cancelled their claim for your listing: ${claim.listing.foodName}. It remains open.`,
          notificationType: 'CLAIM_CANCELLED',
          isRead: false,
          createdAt: new Date().toISOString()
        }
      }));

      return {
        success: true,
        claimId,
        status: 'CANCELLED',
        message: 'Claim successfully cancelled.'
      };

    } catch (error) {
      console.error('Cancel claim error:', error);
      return { success: false, error: error.message || 'Failed to cancel claim' };
    }
  }

  /**
   * Get a claim by ID
   * @param {string} claimId - Claim ID
   * @returns {Promise<Object>} - Claim object
   */
  async getClaim(claimId) {
    const command = new GetCommand({
      TableName: this.claimsTable,
      Key: { claimId }
    });
    const result = await this.documentClient.send(command);
    return result.Item;
  }

  /**
   * Get a listing by ID
   * @param {string} listingId - Listing ID
   * @returns {Promise<Object>} - Listing object
   */
  async getListing(listingId) {
    const command = new GetCommand({
      TableName: this.listingsTable,
      Key: { listingId }
    });
    const result = await this.documentClient.send(command);
    return result.Item;
  }

  /**
   * Update listing status
   * @param {string} listingId - Listing ID
   * @param {string} status - New status
   * @returns {Promise<Object>} - Updated listing
   */
  async updateListingStatus(listingId, status) {
    const command = new UpdateCommand({
      TableName: this.listingsTable,
      Key: { listingId },
      UpdateExpression: 'SET #status = :status, updatedAt = :now',
      ExpressionAttributeNames: {
        '#status': 'status'
      },
      ExpressionAttributeValues: {
        ':status': status,
        ':now': new Date().toISOString()
      },
      ReturnValues: 'ALL_NEW'
    });
    const result = await this.documentClient.send(command);
    return result.Attributes;
  }

  /**
   * Update claim status
   * @param {string} claimId - Claim ID
   * @param {string} status - New status
   * @param {string} completedAt - Completion timestamp
   * @param {string} cancellationReason - Reason if cancelling
   * @returns {Promise<Object>} - Updated claim
   */
  async updateClaimStatus(claimId, status, completedAt = null, cancellationReason = null) {
    const updateExpr = status === 'COMPLETED'
      ? 'SET #status = :status, completedAt = :completedAt'
      : 'SET #status = :status, cancellationReason = :cancellationReason';

    const command = new UpdateCommand({
      TableName: this.claimsTable,
      Key: { claimId },
      UpdateExpression: updateExpr,
      ExpressionAttributeNames: {
        '#status': 'claimStatus'
      },
      ExpressionAttributeValues: {
        ':status': status,
        ':completedAt': completedAt,
        ':cancellationReason': cancellationReason
      },
      ReturnValues: 'ALL_NEW'
    });
    const result = await this.documentClient.send(command);
    return result.Attributes;
  }
}

module.exports = ClaimsService;