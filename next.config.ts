import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Resolve `.wgsl` import graphs at build time so shaders can live in their own
  // files and `import` from each other (and from @vgpu/wgsl-std).
  turbopack: {
    rules: {
      "*.wgsl": {
        // `minify` strips comments and mangles identifiers; the loader
        // self-checks that renaming left no dangling reference.
        loaders: [
          { loader: "@vgpu/wgsl/loader-webpack", options: { minify: true } },
        ],
        as: "*.js",
      },
    },
  },
  // `next build`/`next dev` without --turbopack still use webpack.
  webpack(config) {
    config.module ??= {};
    config.module.rules ??= [];
    config.module.rules.push({
      test: /\.wgsl$/,
      loader: "@vgpu/wgsl/loader-webpack",
      options: { minify: true },
    });
    return config;
  },
};

export default nextConfig;
