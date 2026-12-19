export function getMongoUri(value = process.env.MONGODB_URI): string {
  if (
    !value ||
    !/^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]+(?:\?[^/]*)?$/.test(value)
  ) {
    throw new Error('MONGODB_URI must include the MongoDB database name.');
  }

  return value;
}
