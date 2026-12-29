/// <reference path="../../.sst/platform/config.d.ts" />

// SST VPCs omit NAT by default. Tasks use public subnets for outbound HTTPS.
export const ingestionVpc = new sst.aws.Vpc("IngestionVpc", {
  az: 2,
  transform: {
    securityGroup: {
      ingress: [],
      egress: [
        {
          protocol: "tcp",
          fromPort: 443,
          toPort: 443,
          cidrBlocks: ["0.0.0.0/0"],
        },
      ],
    },
  },
});
