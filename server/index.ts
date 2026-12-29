import "dotenv/config";
import express, { Response, NextFunction } from 'express';
import type { Request } from 'express';
import { registerRoutes } from "./routes";
import { registerStripeRoutes } from "./stripe-routes";
import { registerMarketplaceRoutes } from "./marketplace-routes";
import { serveStatic } from "./static";
import { createServer } from "node:http";
import { sessionMiddleware } from "./auth";
import { previewGuard } from "./preview-guard";

// Preview branch is intentionally not deployable to production.
if (process.env.RAILWAY_PROJECT_ID !== "e4d52e72-0740-4e82-8f97-9ca3324462fa" ||
    !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
  throw new Error("Preview must run in the isolated Railway test project with a Stripe test key.");
}
const app = express();
app.use(previewGuard(process.env.PREVIEW_ACCESS_PASSWORD || ""));
const httpServer = createServer(app);

// Send page visits on www to the main address so sign-ins aren't split across two hosts.
app.use((req, res, next) => {
  if (req.hostname === "www.cornerstonedirectory.com" && (req.method === "GET" || req.method === "HEAD")) {
    return res.redirect(301, `https://cornerstonedirectory.com${req.originalUrl}`);
  }
  next();
});

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));
app.set("trust proxy", 1);
app.use(sessionMiddleware());

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse && !path.startsWith("/api/churches") && !path.startsWith("/api/admin/churches")) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  registerStripeRoutes(app);

  // Stripe redirect landing pages — send browser into hash router
  app.get("/payment-success", (_req, res) => {
    res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Payment Successful</title><script>window.location.replace("/#/dashboard?payment=success");<\/script></head><body></body></html>`);
  });
  app.get("/payment-cancelled", (_req, res) => {
    res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Payment Cancelled</title><script>window.location.replace("/#/register?payment=cancelled");<\/script></head><body></body></html>`);
  });

  await registerRoutes(httpServer, app);
  registerMarketplaceRoutes(app);

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
