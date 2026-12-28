import { defineDomain } from "../../architecture/domain";
import { DOMAIN_MANIFEST } from "../../architecture/manifest";
import { getHealth } from "../../services/health";

export const healthDomain = defineDomain({
  name: "health",
  register(app) {
    app.get(DOMAIN_MANIFEST.health.basePath, (c) => {
      c.header("Cache-Control", "no-store");
      return c.json(getHealth());
    });
  },
});
