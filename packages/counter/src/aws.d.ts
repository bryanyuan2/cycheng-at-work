// The few parts of the Lambda runtime the service uses. The runtime brings the AWS SDK
// itself, so they are declared here and the repo needs no dependency for them.

declare module "@aws-sdk/client-dynamodb" {
  export interface PhotoItem {
    id?: { S: string };
    people?: { N: string };
  }

  export interface UpdateItemInput {
    TableName: string;
    Key: { id: { S: string } };
    UpdateExpression: string;
    ConditionExpression?: string;
    ExpressionAttributeValues: Record<string, { N: string }>;
    ReturnValues: "UPDATED_NEW";
  }

  export class DynamoDB {
    constructor(config: Record<string, never>);
    getItem(input: { TableName: string; Key: { id: { S: string } } }): Promise<{ Item?: PhotoItem }>;
    updateItem(input: UpdateItemInput): Promise<{ Attributes?: PhotoItem }>;
  }
}
