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

const renderPage = (respond: (operation: string) => ApolloLink.Result) => {
  const client = new ApolloClient({
    link: new ApolloLink(({ operationName }) =>
      of(respond(operationName ?? "")),
    ),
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
};

it("does not show a bank that failed to load as an empty one", async () => {
  renderPage((operation) =>
    /question/i.test(operation)
      ? { data: null, errors: [{ message: "The bank is out of reach" }] }
      : { data: { users: [] } },
  );
  expect(await screen.findByText("The bank is out of reach")).toBeVisible();
  expect(screen.queryByText("No questions match.")).not.toBeInTheDocument();
});

it("tells the admin why the server refused", async () => {
  renderPage((operation) =>
    /create/i.test(operation)
      ? {
          data: null,
          errors: [{ message: "Correct answer must be one of the answers." }],
        }
      : { data: { questions: [], users: [] } },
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

it("names who and what before changing a role or deleting", async () => {
  const sent: string[] = [];
  const zara = {
    __typename: "User",
    id: "9",
    username: "zara",
    email: "zara@example.com",
    role: "USER",
  };
  renderPage((operation) => {
    sent.push(operation);
    if (operation === "AllUsers") return { data: { users: [zara] } };
    if (operation === "ChangeUserRole")
      return { data: { changeUserRole: { ...zara, role: "EDITOR" } } };
    return { data: { questions: [] } };
  });
  const type = userEvent.setup();
  await type.click(await screen.findByRole("button", { name: /Operators/ }));
  const role = await screen.findByLabelText("Role for zara");

  await type.selectOptions(role, "ADMIN");
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "zara (zara@example.com) will become ADMIN",
  );
  await type.click(screen.getByRole("button", { name: "Cancel" }));
  expect(role).toHaveValue("USER");
  expect(sent).not.toContain("ChangeUserRole");

  await type.selectOptions(role, "EDITOR");
  await type.click(screen.getByRole("button", { name: "Change role" }));
  await screen.findByText("User role updated");
  expect(sent).toContain("ChangeUserRole");

  await type.click(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "zara (zara@example.com) will be deleted, with their score",
  );
});
