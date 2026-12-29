// Keep SST's managed ECS execution policy for ECR pulls and CloudWatch logs.
// Strip default inline grants for secrets, SSM parameters and ECS Exec.
export const ingestionRoleTransforms = {
  executionRole: { inlinePolicies: [] },
  taskRole: { inlinePolicies: [] },
};

export function createPipeRole(pipeName: string) {
  const account = aws.getCallerIdentityOutput().accountId;
  const region = aws.getRegionOutput().region;
  const partition = aws.getPartitionOutput().partition;
  // Construct the ARN without depending on the pipe that needs this role.
  const source = $interpolate`arn:${partition}:pipes:${region}:${account}:pipe/${pipeName}`;
  return new aws.iam.Role("IngestionPipeRole", {
    assumeRolePolicy: $jsonStringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { Service: "pipes.amazonaws.com" },
          Action: "sts:AssumeRole",
          Condition: {
            StringEquals: { "aws:SourceAccount": account },
            ArnEquals: { "aws:SourceArn": source },
          },
        },
      ],
    }),
  });
}
