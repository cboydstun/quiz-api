import {
  createSchema,
  createYoga,
  type YogaInitialContext,
} from "graphql-yoga";
import { maxAliasesPlugin } from "@escape.tech/graphql-armor-max-aliases";
import { maxDepthPlugin } from "@escape.tech/graphql-armor-max-depth";
import type { GraphQLError, ValidationContext } from "graphql";
import type { Database } from "@quiz/db";
import { buildContext, type Defer, type GraphQLContext } from "./context";
import { resolvers } from "./resolvers/index";
import { typeDefs } from "./typeDefs";

/** Yoga merges the server context into every resolver context, so the
 * schema is declared over the composed type rather than GraphQLContext alone. */
export const schema = createSchema<GraphQLContext & YogaInitialContext>({
  typeDefs,
  resolvers,
});

/** No per-request server context is threaded in; Next hands Yoga the Request. */
type ServerContext = Record<never, never>;

/**
 * By default these plugins throw out of the validator, which Yoga can only
 * treat as a crash: a 500, with a stack trace logged for each request. Reported
 * instead, going over a limit is a validation error like any other.
 */
const asValidationError = {
  propagateOnRejection: false,
  onReject: [
    (context: ValidationContext | null, error: GraphQLError) =>
      context?.reportError(error),
  ],
};

export interface ServerOptions {
  /** Path the route handler is mounted at; Yoga 404s if this disagrees. */
  graphqlEndpoint?: string;
  /** Test seam — pass a PGlite-backed handle instead of the Neon singleton. */
  db?: Database;
  /**
   * How to finish work after responding. The host has to supply it: a promise
   * nobody waits for is dropped when a serverless instance is suspended.
   */
  defer?: Defer;
}

export function createGraphQLServer(options: ServerOptions = {}) {
  const isProduction = process.env.NODE_ENV === "production";

  return createYoga<ServerContext, GraphQLContext>({
    schema,
    graphqlEndpoint: options.graphqlEndpoint ?? "/v1/graphql",

    // Next must receive its own Response class, not the whatwg-node ponyfill.
    fetchAPI: { Response },

    context: ({ request }) =>
      buildContext(request, { db: options.db, defer: options.defer }),

    // Same-origin by construction — the API is a route in the app it serves.
    cors: false,
    landingPage: false,
    graphiql: !isProduction,

    // No client batches requests, and disabling it removes an amplification
    // vector on a public endpoint.
    batching: false,

    // Aliases repeat an operation within one request, and the app uses none.
    // Depth is a precaution: the schema has no cycles and bottoms out at 4,
    // which /trail and /leaderboard both reach, so do not go below that.
    plugins: [
      maxAliasesPlugin({ n: 5, ...asValidationError }),
      maxDepthPlugin({ n: 6, ...asValidationError }),
    ],

    // Left on deliberately. Yoga passes through GraphQLErrors thrown by
    // resolvers (that is how the client-matched auth messages survive) while
    // masking anything unexpected, which would otherwise leak connection
    // strings and stack traces.
    maskedErrors: true,
  });
}
