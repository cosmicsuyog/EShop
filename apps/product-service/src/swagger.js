import swaggerAutogen from "swagger-autogen";

const doc = {
  info: {
    title: "Product Service API",
    description:
      "Catalog browsing, seller product lifecycle, product images, and discount-code APIs.",
    version: "1.0.0",
  },
  host: "localhost:6002",
  basePath: "/api",
  schemes: ["http"],
  consumes: ["application/json", "multipart/form-data"],
  produces: ["application/json"],
  securityDefinitions: {
    bearerAuth: {
      type: "apiKey",
      name: "Authorization",
      in: "header",
      description: "Use the access token as: Bearer <token>",
    },
  },
  tags: [
    { name: "Catalog" },
    { name: "Seller products" },
    { name: "Product images" },
    { name: "Discount codes" },
  ],
};

const outputFile = "./swagger-output.json";
const endpointsFiles = ["./routes/product.router.ts"];

swaggerAutogen(outputFile, endpointsFiles, doc);
