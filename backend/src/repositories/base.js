const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');

class BaseRepository {
  constructor(client, tableName) {
    this.client = client;
    this.documentClient = DynamoDBDocumentClient.from(client);
    this.tableName = tableName;
  }

  async get(id) {
    const command = new GetCommand({
      TableName: this.tableName,
      Key: { id }
    });
    const result = await this.client.send(command);
    return result.Item;
  }

  async list({ limit = 50, lastKey } = {}) {
    const command = new QueryCommand({
      TableName: this.tableName,
      Limit: limit,
      ...(lastKey && { ExclusiveStartKey: lastKey })
    });
    const result = await this.client.send(command);
    return {
      items: result.Items || [],
      lastKey: result.LastEvaluatedKey
    };
  }

  async put(item) {
    const command = new PutCommand({
      TableName: this.tableName,
      Item: item
    });
    await this.client.send(command);
    return item;
  }

  async update(id, updateExpression, expressionAttributeValues, expressionAttributeNames = {}) {
    const command = new UpdateCommand({
      TableName: this.tableName,
      Key: { id },
      UpdateExpression: updateExpression,
      ExpressionAttributeValues: expressionAttributeValues,
      ExpressionAttributeNames: expressionAttributeNames,
      ReturnValues: 'ALL_NEW'
    });
    const result = await this.client.send(command);
    return result.Attributes;
  }

  async delete(id) {
    const command = new DeleteCommand({
      TableName: this.tableName,
      Key: { id }
    });
    await this.client.send(command);
    return true;
  }
}

module.exports = BaseRepository;