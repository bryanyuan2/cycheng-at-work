import type { PhotoItem, UpdateItemInput } from "@aws-sdk/client-dynamodb";

/** The table's items by photo id, as DynamoDB holds them. */
export const items = new Map<string, PhotoItem>();
/** Set to make every call fail, as when the table refuses or does not answer. */
export const failure: { error: Error | null } = { error: null };

/** Stands in for the SDK's client, and takes only the calls the service makes. */
export class DynamoDB {
  async getItem({ Key }: { Key: { id: { S: string } } }): Promise<{ Item?: PhotoItem }> {
    await network();
    const Item = items.get(Key.id.S);
    return Item ? { Item: structuredClone(Item) } : {};
  }

  async updateItem(input: UpdateItemInput): Promise<{ Attributes?: PhotoItem }> {
    await network();
    if (input.UpdateExpression !== "ADD people :one") throw new Error(`Unexpected ${input.UpdateExpression}`);
    const id = input.Key.id.S;
    const item = items.get(id);
    if (input.ConditionExpression === "attribute_exists(id)") {
      if (!item) throw Object.assign(new Error("The conditional request failed"), { name: "ConditionalCheckFailedException" });
    } else if (input.ConditionExpression !== undefined) {
      throw new Error(`Unexpected ${input.ConditionExpression}`);
    }
    const people = { N: String(Number(item?.people?.N ?? 0) + Number(input.ExpressionAttributeValues[":one"]?.N)) };
    items.set(id, { id: { S: id }, people });
    return { Attributes: { people } };
  }
}

/** DynamoDB answers over the network: let requests sent together interleave. */
async function network(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
  if (failure.error) throw failure.error;
}
