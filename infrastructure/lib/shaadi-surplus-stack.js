const cdk = require('aws-cdk-lib');
const {
  Stack,
  RemovalPolicy,
  Duration,
  CfnOutput,
  aws_dynamodb,
  aws_lambda,
  aws_lambda_nodejs,
  aws_apigatewayv2,
  aws_apigatewayv2_integrations,
  aws_cognito,
  aws_sns,
  aws_sns_subscriptions,
  aws_events,
  aws_events_targets,
  aws_iam,
  aws_logs,
} = require('aws-cdk-lib');

class ShaadiSurplusStack extends Stack {
  constructor(scope, id, props = {}) {
    super(scope, id, props);

    const { TABLE_PREFIX = 'shaadi' } = props;

    // ============================================================
    // 1. DynamoDB Tables
    // ============================================================
    const usersTable = new aws_dynamodb.Table(this, 'UsersTable', {
      tableName: `${TABLE_PREFIX}-users`,
      partitionKey: { name: 'userId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
      pointInTimeRecovery: false,
    });
    usersTable.addGlobalSecondaryIndex({
      indexName: 'email-index',
      partitionKey: { name: 'email', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });

    const listingsTable = new aws_dynamodb.Table(this, 'ListingsTable', {
      tableName: `${TABLE_PREFIX}-listings`,
      partitionKey: { name: 'listingId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    // Discovery feed: all OPEN listings, newest first
    listingsTable.addGlobalSecondaryIndex({
      indexName: 'status-createdAt-index',
      partitionKey: { name: 'status', type: aws_dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });
    // Donor dashboard: my listings
    listingsTable.addGlobalSecondaryIndex({
      indexName: 'donorId-index',
      partitionKey: { name: 'donorId', type: aws_dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });

    const claimsTable = new aws_dynamodb.Table(this, 'ClaimsTable', {
      tableName: `${TABLE_PREFIX}-claims`,
      partitionKey: { name: 'claimId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    // One active claim per listing: listingId as GSI PK where claimStatus != CANCELLED is
    // enforced at write time via a listingId-status item (see store/dynamodbStore.js)
    claimsTable.addGlobalSecondaryIndex({
      indexName: 'listingId-index',
      partitionKey: { name: 'listingId', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });
    claimsTable.addGlobalSecondaryIndex({
      indexName: 'receiverId-index',
      partitionKey: { name: 'receiverId', type: aws_dynamodb.AttributeType.STRING },
      sortKey: { name: 'claimedAt', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });

    const notificationsTable = new aws_dynamodb.Table(this, 'NotificationsTable', {
      tableName: `${TABLE_PREFIX}-notifications`,
      partitionKey: { name: 'notificationId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
      timeToLiveAttribute: 'expiresAt',
    });
    notificationsTable.addGlobalSecondaryIndex({
      indexName: 'userId-createdAt-index',
      partitionKey: { name: 'userId', type: aws_dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: aws_dynamodb.AttributeType.STRING },
      projectionType: aws_dynamodb.ProjectionType.ALL,
    });

    const organizationsTable = new aws_dynamodb.Table(this, 'OrganizationsTable', {
      tableName: `${TABLE_PREFIX}-organizations`,
      partitionKey: { name: 'orgId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const campaignsTable = new aws_dynamodb.Table(this, 'CampaignsTable', {
      tableName: `${TABLE_PREFIX}-campaigns`,
      partitionKey: { name: 'campaignId', type: aws_dynamodb.AttributeType.STRING },
      billingMode: aws_dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const allTables = [usersTable, listingsTable, claimsTable, notificationsTable, organizationsTable, campaignsTable];

    // ============================================================
    // 2. Cognito User Pool
    // ============================================================
    const userPool = new aws_cognito.UserPool(this, 'UserPool', {
      userPoolName: 'shaadi-surplus-users',
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        phoneNumber: { required: false, mutable: true },
        givenName: { required: false, mutable: true },
      },
      customAttributes: {
        role: new aws_cognito.StringAttribute({ minLen: 3, maxLen: 20, mutable: true }),
        fullName: new aws_cognito.StringAttribute({ minLen: 1, maxLen: 100, mutable: true }),
        organizationName: new aws_cognito.StringAttribute({ minLen: 0, maxLen: 100, mutable: true }),
        maxPickupCapacity: new aws_cognito.NumberAttribute({ min: 0, max: 100000, mutable: true }),
        foodPreference: new aws_cognito.StringAttribute({ minLen: 0, maxLen: 20, mutable: true }),
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: aws_cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const userPoolClient = userPool.addClient('WebClient', {
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      accessTokenValidity: Duration.hours(24),
      idTokenValidity: Duration.hours(24),
      refreshTokenValidity: Duration.days(30),
    });

    // ============================================================
    // 3. SNS Topic (email notifications)
    // ============================================================
    const notificationsTopic = new aws_sns.Topic(this, 'NotificationsTopic', {
      topicName: 'shaadi-surplus-notifications',
      displayName: 'Shaadi Surplus Alerts',
    });

    // ============================================================
    // 4. Lambda — API backend (wraps existing Express app)
    // ============================================================
    const apiLambda = new aws_lambda_nodejs.NodejsFunction(this, 'ApiLambda', {
      functionName: 'shaadi-surplus-api',
      entry: '../backend/lambda/api-handler.js',
      handler: 'handler',
      runtime: aws_lambda.Runtime.NODEJS_20_X,
      memorySize: 512,
      timeout: Duration.seconds(30),
      bundling: {
        nodeModules: [
          '@aws-sdk/client-dynamodb',
          '@aws-sdk/lib-dynamodb',
          '@aws-sdk/client-sns',
          '@aws-sdk/client-cognito-identity-provider',
          '@aws-sdk/client-bedrock-runtime',
          'express',
          'cors',
          'helmet',
          'bcryptjs',
          'jsonwebtoken',
          'express-rate-limit',
          'ajv',
          'uuid',
          'dotenv',
        ],
        forceDockerBundling: false,
      },
      environment: {
        NODE_OPTIONS: '--enable-source-maps',
        TABLE_PREFIX,
        USERS_TABLE: usersTable.tableName,
        LISTINGS_TABLE: listingsTable.tableName,
        CLAIMS_TABLE: claimsTable.tableName,
        NOTIFICATIONS_TABLE: notificationsTable.tableName,
        ORGANIZATIONS_TABLE: organizationsTable.tableName,
        CAMPAIGNS_TABLE: campaignsTable.tableName,
        SNS_TOPIC_ARN: notificationsTopic.topicArn,
        COGNITO_USER_POOL_ID: userPool.userPoolId,
        COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
        AWS_REGION_NAME: this.region,
        CORS_ORIGIN: '*',
        GRACE_PERIOD_MINUTES: '120',
        SEED_DEMO_DATA: 'true',
      },
      logRetention: aws_logs.RetentionDays.ONE_WEEK,
    });

    allTables.forEach((t) => t.grantReadWriteData(apiLambda));
    notificationsTopic.grantPublish(apiLambda);

    // Cognito admin actions for user sync (list users, set custom attrs)
    apiLambda.addToRolePolicy(new aws_iam.PolicyStatement({
      actions: [
        'cognito-idp:AdminGetUser',
        'cognito-idp:AdminUpdateUserAttributes',
        'cognito-idp:AdminListGroupsForUser',
        'cognito-idp:ListUsers',
      ],
      resources: [userPool.userPoolArn],
    }));

    // ============================================================
    // 5. Lambda — EventBridge scheduled expiry service
    // ============================================================
    const expiryLambda = new aws_lambda_nodejs.NodejsFunction(this, 'ExpiryLambda', {
      functionName: 'shaadi-surplus-expiry',
      entry: '../backend/lambda/expiry-handler.js',
      handler: 'handler',
      runtime: aws_lambda.Runtime.NODEJS_20_X,
      memorySize: 256,
      timeout: Duration.minutes(1),
      bundling: {
        nodeModules: ['@aws-sdk/client-dynamodb', '@aws-sdk/lib-dynamodb', '@aws-sdk/client-sns'],
      },
      environment: {
        TABLE_PREFIX,
        LISTINGS_TABLE: listingsTable.tableName,
        CLAIMS_TABLE: claimsTable.tableName,
        NOTIFICATIONS_TABLE: notificationsTable.tableName,
        SNS_TOPIC_ARN: notificationsTopic.topicArn,
        AWS_REGION_NAME: this.region,
      },
      logRetention: aws_logs.RetentionDays.ONE_WEEK,
    });

    listingsTable.grantReadWriteData(expiryLambda);
    claimsTable.grantReadWriteData(expiryLambda);
    notificationsTable.grantWriteData(expiryLambda);
    notificationsTopic.grantPublish(expiryLambda);

    new aws_events.Rule(this, 'ExpiryRule', {
      ruleName: 'shaadi-surplus-expiry-check',
      description: 'Runs the listing expiry service hourly',
      schedule: aws_events.Schedule.rate(Duration.hours(1)),
      targets: [new aws_events_targets.LambdaFunction(expiryLambda)],
    });

    // ============================================================
    // 6. HTTP API Gateway -> Lambda (proxy all /api routes)
    // ============================================================
    const httpApi = new aws_apigatewayv2.HttpApi(this, 'HttpApi', {
      apiName: 'shaadi-surplus-api',
      corsPreflight: {
        allowOrigins: ['*'],
        allowMethods: [
          aws_apigatewayv2.CorsHttpMethod.GET,
          aws_apigatewayv2.CorsHttpMethod.POST,
          aws_apigatewayv2.CorsHttpMethod.PUT,
          aws_apigatewayv2.CorsHttpMethod.PATCH,
          aws_apigatewayv2.CorsHttpMethod.DELETE,
          aws_apigatewayv2.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
        allowCredentials: false,
        maxAge: Duration.days(1),
      },
    });

    const integration = new aws_apigatewayv2_integrations.HttpLambdaIntegration(
      'ApiIntegration',
      apiLambda
    );

    httpApi.addRoutes({
      path: '/api/{proxy+}',
      methods: [
        aws_apigatewayv2.HttpMethod.ANY,
      ],
      integration,
    });
    // Health check at root /api (no proxy suffix)
    httpApi.addRoutes({
      path: '/api',
      methods: [aws_apigatewayv2.HttpMethod.ANY],
      integration,
    });

    // ============================================================
    // 7. Outputs
    // ============================================================
    new CfnOutput(this, 'ApiBaseUrl', {
      value: `${httpApi.apiEndpoint}/api`,
      description: 'Base URL for VITE_API_BASE_URL',
    });
    new CfnOutput(this, 'UserPoolId', {
      value: userPool.userPoolId,
    });
    new CfnOutput(this, 'UserPoolClientId', {
      value: userPoolClient.userPoolClientId,
    });
    new CfnOutput(this, 'SnsTopicArn', {
      value: notificationsTopic.topicArn,
    });
    new CfnOutput(this, 'ListingsTableName', { value: listingsTable.tableName });
    new CfnOutput(this, 'UsersTableName', { value: usersTable.tableName });
    new CfnOutput(this, 'ClaimsTableName', { value: claimsTable.tableName });
  }
}

module.exports = { ShaadiSurplusStack };
