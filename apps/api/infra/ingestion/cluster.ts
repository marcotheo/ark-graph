import { ingestionVpc } from "./network";

export const ingestionCluster = new sst.aws.Cluster("IngestionCluster", {
  vpc: ingestionVpc,
});
