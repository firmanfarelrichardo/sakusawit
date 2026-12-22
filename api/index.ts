import type { IncomingMessage, ServerResponse } from 'node:http';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { handler } = require('../apps/api/dist/serverless.js') as {
    handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
};

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    await handler(req, res);
}
