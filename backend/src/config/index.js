require('dotenv').config();

const region = process.env.AWS_REGION || 'ap-southeast-2';

// AWS Clients - will be initialized in services
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand
} = require('@aws-sdk/lib-dynamodb');

module.exports = { region, DynamoDBClient, DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand };