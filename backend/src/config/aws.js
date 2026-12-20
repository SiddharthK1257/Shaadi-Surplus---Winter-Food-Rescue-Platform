require('dotenv').config();

const region = process.env.AWS_REGION || 'ap-southeast-2';

// AWS clients will be initialized in services when credentials are available
// For demo mode, export region only - clients are optional/module-loaded

module.exports = { region };