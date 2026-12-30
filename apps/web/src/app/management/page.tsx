"use client";

import { messageFrom } from "@/lib/errors";
import React, { useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CombinedGraphQLErrors,
  gql,
  type ErrorLike,
  type TypedDocumentNode,
} from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { AccountUnavailable } from "@/components/AccountUnavailable";
import { useAuth } from "@/contexts/AuthContext";
import Banner, { type BannerKind } from "@/components/Banner";
import { Alert, Label, Spinner } from "@/components/ds";
import { cleanAnswers, splitAnswers } from "@/lib/questions";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  USER_ADMIN_ROLES,
  type NewUser,
  type Question,
  type Role,
  type User,
} from "@/types";

import BlogManagement from "./BlogManagement";
import Sidebar from "./Sidebar";
import QuestionManagement from "./QuestionManagement";
import UserManagement from "./UserManagement";

// GraphQL queries and mutations
const GET_ALL_USERS: TypedDocumentNode<AllUsersResult> = gql`
  query AllUsers {
    users {
      id
      username
      email
      role
    }
  }
`;

const GET_ALL_QUESTIONS: TypedDocumentNode<AllQuestionsResult> = gql`
  query AllQuestions {
    questions {
      id
      prompt
      questionText
      answers
      correctAnswer
      hint
      explanation
      points
      domain
      createdBy {
        id
        username
      }
    }
  }
`;

const CREATE_QUESTION: TypedDocumentNode<
  CreateQuestionResult,
  CreateQuestionVars
> = gql`
  mutation CreateQuestion($input: CreateQuestionInput!) {
    createQuestion(input: $input) {
      id
      prompt
      questionText
      answers
      correctAnswer
      hint
      explanation
      points
      domain
    }
  }
`;

const UPDATE_QUESTION: TypedDocumentNode<
  UpdateQuestionResult,
  UpdateQuestionVars
> = gql`
  mutation UpdateQuestion($questionId: ID!, $input: UpdateQuestionInput!) {
    updateQuestion(id: $questionId, input: $input) {
      id
      prompt
      questionText
      answers
      correctAnswer
      hint
      explanation
      points
      domain
      createdBy {
        id
        username
      }
    }
  }
`;

const DELETE_QUESTION: TypedDocumentNode<
  DeleteQuestionResult,
  DeleteQuestionVars
> = gql`
  mutation DeleteQuestion($questionId: ID!) {
    deleteQuestion(id: $questionId)
  }
`;

const REGISTER_USER: TypedDocumentNode<RegisterUserResult, RegisterUserVars> =
  gql`
    mutation RegisterUser($input: CreateUserInput!) {
      register(input: $input) {
        user {
          id
          username
          email
          role
        }
        token
      }
    }
  `;

const CHANGE_USER_ROLE: TypedDocumentNode<
  ChangeUserRoleResult,
  ChangeUserRoleVars
> = gql`
  mutation ChangeUserRole($userId: ID!, $newRole: Role!) {
    changeUserRole(userId: $userId, newRole: $newRole) {
      id
      username
      email
      role
    }
  }
`;

const DELETE_USER: TypedDocumentNode<DeleteUserResult, DeleteUserVars> = gql`
  mutation DeleteUser($userId: ID!) {
    deleteUser(userId: $userId)
  }
`;

// Operation result / variable types. Every field is nullable where the backend
// may omit it: errorPolicy is "all", so a partial response yields data === null.
interface AllUsersResult {
  users: User[] | null;
}

interface AllQuestionsResult {
  questions: Question[] | null;
}

interface QuestionInput {
  prompt: string;
  questionText: string;
  answers: string[];
  correctAnswer: string;
  hint: string;
  explanation: string;
  points: number;
  domain: string;
}

interface CreateQuestionResult {
  createQuestion: Question | null;
}
interface CreateQuestionVars {
  input: QuestionInput;
}

interface UpdateQuestionResult {
  updateQuestion: Question | null;
}
interface UpdateQuestionVars {
  questionId: string;
  input: QuestionInput;
}

interface DeleteQuestionResult {
  deleteQuestion: boolean | null;
}
interface DeleteQuestionVars {
  questionId: string;
}

interface RegisterUserResult {
  register: { user: User; token: string } | null;
}
interface RegisterUserVars {
  input: NewUser;
}

interface ChangeUserRoleResult {
  changeUserRole: User | null;
}
interface ChangeUserRoleVars {
  userId: string;
  newRole: Role;
}

interface DeleteUserResult {
  deleteUser: boolean | null;
}
interface DeleteUserVars {
  userId: string;
}

interface PendingConfirmation {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

interface MainContentProps {
  activeTab: string;
  user: User;
  usersData?: AllUsersResult;
  usersLoading: boolean;
  usersError?: ErrorLike;
  questionsData?: AllQuestionsResult;
  questionsLoading: boolean;
  questionsError?: ErrorLike;
  handleChangeUserRole: (userId: string, newRole: Role) => void;
  handleDeleteUser: (userId: string) => void;
  handleCreateQuestion: (event: React.FormEvent<HTMLFormElement>) => void;
  handleUpdateQuestion: (id: string, updatedQuestion: Question) => void;
  handleDeleteQuestion: (id: string) => void;
  editingQuestion: Question | null;
  setEditingQuestion: (question: Question | null) => void;
  handleRegisterUser: (newUser: NewUser) => Promise<string | null>;
}

// Main content area
const MainContent: React.FC<MainContentProps> = ({
  activeTab,
  user,
  usersData,
  usersLoading,
  usersError,
  questionsData,
  questionsLoading,
  questionsError,
  ...props
}) => {
  switch (activeTab) {
    case "users":
      // Not while refreshing: that would close whatever is open in the table.
      if (usersLoading && !usersData)
        return <Spinner within="panel" label="Loading operators" />;
      if (usersError)
        return (
          <Alert tone="abort">
            {messageFrom(
              usersError,
              "Operators could not be loaded. Try again shortly.",
            )}
          </Alert>
        );
      return <UserManagement user={user} usersData={usersData} {...props} />;
    case "questions":
      return (
        <>
          {questionsError && (
            <Alert tone="abort" className="mb-6">
              {messageFrom(
                questionsError,
                "Questions could not be loaded. Try again shortly.",
              )}
            </Alert>
          )}
          <QuestionManagement
            user={user}
            questionsData={questionsData}
            unavailable={
              questionsData?.questions
                ? undefined
                : questionsLoading
                  ? "Loading questions."
                  : questionsError && "Questions could not be loaded."
            }
            {...props}
          />
        </>
      );
    case "posts":
      return <BlogManagement />;
    default:
      return (
        <Alert tone="info" kicker="NOTICE">
          Select a tab
        </Alert>
      );
  }
};

const canManageUsers = (role: Role | undefined) =>
  role !== undefined && USER_ADMIN_ROLES.includes(role);

const ManagementPage: React.FC = () => {
  const router = useRouter();
  const { user, loading: authLoading, error: authError, retry } = useAuth();
  const [activeTab, setActiveTab] = useState<string>("questions");
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: BannerKind;
    text: string;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(
    null,
  );

  const notify = useCallback((kind: BannerKind, text: string) => {
    setFeedback({ kind, text });
  }, []);

  const {
    loading: usersLoading,
    error: usersError,
    data: usersData,
    refetch: refetchUsers,
  } = useQuery(GET_ALL_USERS, {
    skip: !canManageUsers(user?.role),
    fetchPolicy: "network-only",
  });

  const {
    data: questionsData,
    loading: questionsLoading,
    error: questionsError,
    refetch: refetchQuestions,
  } = useQuery(GET_ALL_QUESTIONS, { fetchPolicy: "network-only" });

  const [createQuestion] = useMutation(CREATE_QUESTION);
  const [updateQuestion] = useMutation(UPDATE_QUESTION);
  const [deleteQuestion] = useMutation(DELETE_QUESTION);
  const [registerUser] = useMutation(REGISTER_USER);
  const [changeUserRole] = useMutation(CHANGE_USER_ROLE);
  const [deleteUser] = useMutation(DELETE_USER);

  const handleCreateQuestion = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const form = event.currentTarget;
    const readField = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement).value;

    const points = parseInt(readField("points"), 10);
    if (Number.isNaN(points)) {
      notify("error", "Points must be a number");
      return;
    }

    try {
      const { data, error } = await createQuestion({
        variables: {
          input: {
            prompt: readField("prompt"),
            questionText: readField("questionText"),
            answers: splitAnswers(readField("answers")),
            correctAnswer: readField("correctAnswer"),
            hint: readField("hint"),
            explanation: readField("explanation"),
            points,
            domain: readField("domain"),
          },
        },
      });
      if (!data?.createQuestion) {
        notify("error", messageFrom(error, "Error adding question"));
        return;
      }
      notify("success", "Question added successfully");
      form.reset();
      refetchQuestions();
    } catch (err) {
      notify("error", "Error adding question");
      console.error(err);
    }
  };

  const handleUpdateQuestion = async (
    questionId: string,
    updatedQuestion: Question,
  ) => {
    try {
      const { data, error } = await updateQuestion({
        variables: {
          questionId,
          input: {
            prompt: updatedQuestion.prompt,
            questionText: updatedQuestion.questionText,
            answers: cleanAnswers(updatedQuestion.answers),
            correctAnswer: updatedQuestion.correctAnswer,
            hint: updatedQuestion.hint ?? "",
            explanation: updatedQuestion.explanation ?? "",
            points: updatedQuestion.points,
            domain: updatedQuestion.domain ?? "",
          },
        },
      });
      if (!data?.updateQuestion) {
        notify("error", messageFrom(error, "Failed to update question"));
        return;
      }
      notify("success", "Question updated successfully");
      setEditingQuestion(null);
      refetchQuestions();
    } catch (err) {
      console.error("Error updating question:", err);
      notify("error", "Failed to update question");
    }
  };

  const handleDeleteQuestion = (questionId: string) => {
    const question = questionsData?.questions?.find((q) => q.id === questionId);
    setConfirmation({
      title: "Delete question",
      message: `"${question?.questionText ?? "This question"}" will be deleted, along with every answer anybody has given to it. Points already earned stay; accuracy by topic will change. This cannot be undone.`,
      confirmLabel: "Delete question",
      onConfirm: async () => {
        setConfirmation(null);
        try {
          const { data, error } = await deleteQuestion({
            variables: { questionId },
          });
          if (data?.deleteQuestion) {
            refetchQuestions();
            notify("success", "Question deleted successfully");
          } else {
            notify("error", messageFrom(error, "Failed to delete question"));
          }
        } catch (err) {
          console.error("Error deleting question:", err);
          notify("error", "Error deleting question");
        }
      },
    });
  };

  /** Resolves to why it was refused, for the dialog to show, or to null. */
  const handleRegisterUser = async (
    newUser: NewUser,
  ): Promise<string | null> => {
    try {
      const { data, error } = await registerUser({
        variables: {
          input: {
            username: newUser.username,
            email: newUser.email,
            password: newUser.password,
            role: newUser.role,
          },
        },
      });
      if (data?.register?.user) {
        notify("success", "User registered successfully");
        refetchUsers();
        return null;
      }
      return messageFrom(error, "Failed to register user");
    } catch (err) {
      console.error("Error registering user:", err);
      return "Failed to register user";
    }
  };

  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.push("/login");
      return;
    }
    if (!user) return;
    if (canManageUsers(user.role)) {
      if (activeTab === "users") {
        refetchUsers();
      }
    } else if (activeTab === "users") {
      setActiveTab("questions");
    }
  }, [authLoading, authError, user, router, activeTab, refetchUsers]);

  const describeUser = (userId: string) => {
    const target = usersData?.users?.find((u) => u.id === userId);
    return target ? `${target.username} (${target.email})` : "This user";
  };

  // Asked first: a list changes with one arrow key, and takes effect at once.
  const handleChangeUserRole = (userId: string, newRole: Role) => {
    setConfirmation({
      title: "Change role",
      message: `${describeUser(userId)} will become ${newRole}, starting now.`,
      confirmLabel: "Change role",
      onConfirm: () => {
        setConfirmation(null);
        void changeRole(userId, newRole);
      },
    });
  };

  const changeRole = async (userId: string, newRole: Role) => {
    try {
      const { data, error } = await changeUserRole({
        variables: { userId, newRole },
      });
      if (!data?.changeUserRole) {
        notify("error", messageFrom(error, "Error changing user role"));
        return;
      }
      await refetchUsers();
      notify("success", "User role updated");
    } catch (err) {
      notify("error", "Error changing user role");
      console.error(err);
    }
  };

  const handleDeleteUser = (userId: string) => {
    setConfirmation({
      title: "Delete user",
      message: `${describeUser(userId)} will be deleted, with their score and all of their answers. This cannot be undone.`,
      confirmLabel: "Delete user",
      onConfirm: async () => {
        setConfirmation(null);
        try {
          const { data, error } = await deleteUser({ variables: { userId } });
          if (data?.deleteUser) {
            await refetchUsers();
            notify("success", "User deleted successfully");
          } else {
            notify("error", messageFrom(error, "Failed to delete user"));
          }
        } catch (err) {
          notify("error", "Error deleting user");
          console.error(err);
        }
      },
    });
  };

  if (authLoading) return <Spinner label="Loading control" />;
  if (!user) return authError ? <AccountUnavailable onRetry={retry} /> : null;

  return (
    <div className="flex min-h-screen flex-col lg:flex-row border-t border-line-hairline">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} user={user} />
      <div className="min-w-0 grow px-4 py-10 sm:px-8">
        <Label tag="///" className="mb-6">
          Control
        </Label>
        <h1 className="m-0 mb-8 text-2xl font-medium tracking-tight text-bone-100">
          {{ users: "Operators", posts: "Blog" }[activeTab] ?? "Question bank"}
        </h1>
        {feedback && (
          <Banner
            kind={feedback.kind}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}
        <div>
          <MainContent
            activeTab={activeTab}
            user={user}
            usersData={usersData}
            usersLoading={usersLoading}
            usersError={usersError}
            questionsData={questionsData}
            questionsLoading={questionsLoading}
            questionsError={questionsError}
            handleChangeUserRole={handleChangeUserRole}
            handleDeleteUser={handleDeleteUser}
            handleCreateQuestion={handleCreateQuestion}
            handleUpdateQuestion={handleUpdateQuestion}
            handleDeleteQuestion={handleDeleteQuestion}
            editingQuestion={editingQuestion}
            setEditingQuestion={setEditingQuestion}
            handleRegisterUser={handleRegisterUser}
          />
        </div>
      </div>
      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          message={confirmation.message}
          confirmLabel={confirmation.confirmLabel}
          onConfirm={confirmation.onConfirm}
          onCancel={() => setConfirmation(null)}
        />
      )}
    </div>
  );
};

export default ManagementPage;
