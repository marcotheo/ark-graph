import { ingestionCluster } from "./cluster";
import { ingestionRoleTransforms } from "./permissions";

export const ingestionTask = new sst.aws.Task("IngestionTask", {
  cluster: ingestionCluster,
  dev: false,
  // With an SST VPC, outbound public IP assignment is independent of ingress.
  public: false,
  architecture: "x86_64",
  cpu: "0.25 vCPU",
  memory: "0.5 GB",
  image: { context: "../ingestion" },
  logging: { retention: "1 week" },
  transform: ingestionRoleTransforms,
});
