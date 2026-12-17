import { jwtAuthMiddleware } from "xmcp";

const { JWT_SECRET, JWT_ISSUER, JWT_AUDIENCE } = process.env;

if (!JWT_SECRET || !JWT_ISSUER || !JWT_AUDIENCE) {
  throw new Error("Set JWT_SECRET, JWT_ISSUER and JWT_AUDIENCE");
}

export default jwtAuthMiddleware({
  secret: JWT_SECRET,
  algorithms: ["HS256"],
  issuer: JWT_ISSUER,
  audience: JWT_AUDIENCE,
  maxAge: "1h",
});
