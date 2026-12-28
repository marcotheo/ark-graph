import "../../utils/env";
import { createDomainLambdaHandler } from "../../architecture/lambda";
import { healthDomain } from "./index";

export const handler = createDomainLambdaHandler(healthDomain);
