import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* the laptop worker's zip goes with the route that hands it out (tools/pack_worker.py) */
  outputFileTracingIncludes: { "/api/worker/code": ["./worker/worker.zip"] },
};

export default nextConfig;
