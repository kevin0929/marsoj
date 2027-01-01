/* global db, process */
// Runs once, when the MongoDB volume is empty.
db.getSiblingDB('marsoj').createUser({
  user: 'mars-app',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'marsoj' }],
});
