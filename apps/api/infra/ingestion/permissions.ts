// Keep SST's managed ECS execution policy for ECR pulls and CloudWatch logs.
// Strip default inline grants for secrets, SSM parameters and ECS Exec.
export const ingestionRoleTransforms = {
  executionRole: { inlinePolicies: [] },
  taskRole: { inlinePolicies: [] },
};
