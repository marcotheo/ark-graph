import { defineDomain } from "../../architecture/domain";
import { DOMAIN_MANIFEST } from "../../architecture/manifest";
import { auth } from "../../utils/auth";

const { basePath } = DOMAIN_MANIFEST.auth;

/**
 * Auth is not a special case — it is registered through the exact same
 * `DomainDefinition` mechanism as every future business domain. This is
 * the reference implementation for the domain registration pattern.
 */
export const authDomain = defineDomain({
  name: "auth",
  register(app) {
    app.on(["POST", "GET"], `${basePath}/*`, (c) => auth.handler(c.req.raw));
  },
});
