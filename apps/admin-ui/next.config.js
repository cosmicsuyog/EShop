/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['Packages'],
  images: { remotePatterns: [{ protocol: 'https', hostname: 'ik.imagekit.io' }] },
};
module.exports = nextConfig;
