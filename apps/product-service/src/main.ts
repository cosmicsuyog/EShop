import { createApp } from './app.js';
import swaggerUi from 'swagger-ui-express';
// The service bundle is emitted as CommonJS, so keep the generated JSON loaded
// with the same runtime pattern used by the auth service.
const swaggerDocument = require('./swagger-output.json');

const port = process.env.PORT || 6002;
const app = createApp();

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.get('/docs-json', (_req, res) => {
  res.json(swaggerDocument);
});

const server = app.listen(port, () => {
  console.log(`Product service is listening at http://localhost:${port}`);
  console.log(`Swagger Docs available at http://localhost:${port}/api-docs`);
});

server.on('error', (error) => {
  console.error('Product service server error:', error);
});
