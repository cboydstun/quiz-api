import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { of } from "rxjs";
import { expect, it, vi } from "vitest";
import ManagementPage from "./page";

const user = { _id: "u1", username: "chief", role: "ADMIN" };
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user, loading: false }),
}));

it("tells the admin why the server refused", async () => {
  const link = new ApolloLink(({ operationName }) =>
    of(
      /create/i.test(operationName ?? "")
        ? {
            data: null,
            errors: [{ message: "Correct answer must be one of the answers." }],
          }
        : { data: { questions: [], users: [] } },
    ),
  );
  const client = new ApolloClient({
    link,
    cache: new InMemoryCache(),
    defaultOptions: {
      watchQuery: { fetchPolicy: "network-only", errorPolicy: "all" },
      query: { fetchPolicy: "network-only", errorPolicy: "all" },
      mutate: { errorPolicy: "all" },
    },
  });
  render(
    <ApolloProvider client={client}>
      <ManagementPage />
    </ApolloProvider>,
  );
  const type = userEvent.setup();
  await type.type(await screen.findByLabelText("Prompt"), "AC 107-2A");
  await type.type(screen.getByLabelText("Question Text"), "Which one?");
  await type.type(screen.getByLabelText("Answers"), "A{Enter}B");
  await type.type(screen.getByLabelText("Correct Answer"), "C");
  await type.clear(screen.getByLabelText("Points"));
  await type.type(screen.getByLabelText("Points"), "1");
  await type.click(screen.getByRole("button", { name: "Create Question" }));
  expect(
    await screen.findByText(/must be one of the answers/),
  ).toBeInTheDocument();
});
