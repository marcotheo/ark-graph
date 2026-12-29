import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import {
  serializeIngestionMessage,
  type IngestionEvent,
} from "ingestion-contracts";

let client: SQSClient | undefined;

export async function enqueue(queueUrl: string, event: IngestionEvent) {
  client ??= new SQSClient({});
  const command = new SendMessageCommand({
    QueueUrl: queueUrl,
    MessageBody: serializeIngestionMessage(event),
  });
  const { MessageId } = await client.send(command, {
    abortSignal: AbortSignal.timeout(7000),
  });
  if (!MessageId) throw new Error("Missing SQS acknowledgement");
  return MessageId;
}
