"use client";

import React, { useState, useMemo } from "react";
import { questionNotes } from "@/lib/question-checks";
import { joinAnswers } from "@/lib/questions";
import type { Question, User } from "@/types";
import {
  cn,
  Button,
  Checkbox,
  DataTable,
  Label,
  Panel,
  TextField,
  type DataTableColumn,
  type SortDirection,
} from "@/components/ds";

type SortField =
  | "prompt"
  | "questionText"
  | "answers"
  | "correctAnswer"
  | "hint"
  | "explanation"
  | "points"
  | "domain"
  | "createdBy";

// Explicit label -> sort field mapping. Deriving the field from the label
// silently broke every multi-word column ("Question Text" -> "questiontext").
const COLUMNS: { label: string; field: SortField | null }[] = [
  { label: "Prompt", field: "prompt" },
  { label: "Question Text", field: "questionText" },
  { label: "Answers", field: "answers" },
  { label: "Correct Answer", field: "correctAnswer" },
  { label: "Hint", field: "hint" },
  { label: "Explanation", field: "explanation" },
  { label: "Points", field: "points" },
  { label: "Domain", field: "domain" },
  { label: "Created By", field: "createdBy" },
  { label: "Actions", field: null },
];

/** The editable columns, in the order they appear in the table. */
const EDITABLE_FIELDS = [
  "prompt",
  "questionText",
  "answers",
  "correctAnswer",
  "hint",
  "explanation",
  "points",
  "domain",
] as const;

/** What the table shows, and so what the search box looks through. */
const SEARCHED = [...EDITABLE_FIELDS, "createdBy"] as const;

function textOf(question: Question, field: SortField): string {
  if (field === "answers") return question.answers.join(", ");
  if (field === "createdBy") return question.createdBy?.username ?? "";
  return String(question[field] ?? "");
}

/** What is worth another look, under the question it is about. */
function Notes({ question }: { question: Question }) {
  const notes = questionNotes(question);
  if (notes.length === 0) return null;
  return (
    <ul className="m-0 mt-2 list-none p-0 font-mono text-3xs uppercase tracking-label text-caution">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

interface QuestionManagementProps {
  user: User;
  questionsData?: { questions: Question[] | null };
  /** Shown in the table while there are no questions to show. */
  unavailable?: string;
  handleCreateQuestion: (event: React.FormEvent<HTMLFormElement>) => void;
  handleUpdateQuestion: (id: string, updatedQuestion: Question) => void;
  handleDeleteQuestion: (id: string) => void;
  editingQuestion: Question | null;
  setEditingQuestion: (question: Question | null) => void;
}

const QuestionManagement: React.FC<QuestionManagementProps> = ({
  questionsData,
  unavailable,
  handleCreateQuestion,
  handleUpdateQuestion,
  handleDeleteQuestion,
  editingQuestion,
  setEditingQuestion,
}) => {
  const [sortField, setSortField] = useState<SortField>("prompt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [searchQuery, setSearchQuery] = useState("");
  const [notedOnly, setNotedOnly] = useState(false);

  const handleSort = (field: string) => {
    if (field === sortField) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field as SortField);
      setSortDirection("asc");
    }
  };

  const editingId = editingQuestion?.id;
  const filteredAndSortedQuestions = useMemo(() => {
    const filtered = (questionsData?.questions ?? []).filter((question) => {
      // The one being edited stays, or it would vanish at the last correction.
      if (
        notedOnly &&
        question.id !== editingId &&
        questionNotes(question).length === 0
      )
        return false;
      const wanted = searchQuery.toLowerCase();
      return SEARCHED.some((field) =>
        textOf(question, field).toLowerCase().includes(wanted),
      );
    });

    const way = sortDirection === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sortField === "points") return way * (a.points - b.points);
      const left = textOf(a, sortField);
      const right = textOf(b, sortField);
      // Empty ones last, whichever way the column is sorted.
      if (!left || !right) return Number(!left) - Number(!right);
      return way * left.localeCompare(right);
    });
  }, [
    questionsData,
    searchQuery,
    sortField,
    sortDirection,
    notedOnly,
    editingId,
  ]);

  const isEditableField = (
    key: string,
  ): key is (typeof EDITABLE_FIELDS)[number] =>
    (EDITABLE_FIELDS as readonly string[]).includes(key);

  const renderCellContent = (
    question: Question,
    field: string,
  ): React.ReactNode => {
    if (!isEditableField(field)) return "";

    if (editingQuestion?.id === question.id) {
      const shared = {
        "aria-label": field,
        className:
          "w-full border border-line-hairline bg-ink-950 px-2 py-1 font-mono text-sm tracking-mono text-bone-100 outline-hidden transition-fast focus:border-signal focus:shadow-glow-focus",
      };
      if (field === "points")
        return (
          <input
            {...shared}
            type="number"
            className={cn(shared.className, "min-w-[8ch]")}
            value={editingQuestion.points}
            onChange={(e) =>
              // An emptied number input yields NaN, which the backend rejects
              // and React warns about as an uncontrolled value.
              setEditingQuestion({
                ...editingQuestion,
                points: parseInt(e.target.value, 10) || 0,
              })
            }
          />
        );
      return (
        // Several lines, and not an <input>, which drops the line breaks in a
        // prompt as soon as it shows it.
        <textarea
          {...shared}
          rows={field === "domain" ? 2 : 6}
          className={cn(
            shared.className,
            field === "domain" ? "min-w-[16ch]" : "min-w-[32ch]",
          )}
          value={
            field === "answers"
              ? joinAnswers(editingQuestion.answers)
              : (editingQuestion[field] ?? "")
          }
          onChange={(e) =>
            setEditingQuestion({
              ...editingQuestion,
              [field]:
                field === "answers"
                  ? e.target.value.split("\n")
                  : e.target.value,
            })
          }
        />
      );
    }

    if (field === "answers")
      return (
        <ul className="m-0 list-none p-0">
          {question.answers.map((answer) => (
            <li key={answer}>{answer}</li>
          ))}
        </ul>
      );
    if (field === "domain") {
      return (
        question.domain ?? (
          <span className="font-mono text-3xs uppercase tracking-label text-mute-500">
            Unassigned
          </span>
        )
      );
    }
    return String(question[field] ?? "");
  };

  const columns: Array<string | DataTableColumn> = COLUMNS.map((col) =>
    col.field ? { label: col.label, sortKey: col.field } : col.label,
  );

  const rows = filteredAndSortedQuestions.map((question) => [
    ...EDITABLE_FIELDS.map((field) =>
      field === "questionText" ? (
        <React.Fragment key={field}>
          {renderCellContent(question, field)}
          <Notes
            question={
              editingQuestion?.id === question.id ? editingQuestion : question
            }
          />
        </React.Fragment>
      ) : (
        renderCellContent(question, field)
      ),
    ),
    question.createdBy?.username ?? "—",
    <div key="actions" className="flex gap-2">
      {editingQuestion?.id === question.id ? (
        <>
          <Button
            variant="go"
            size="sm"
            onClick={() => handleUpdateQuestion(question.id, editingQuestion)}
          >
            Save
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditingQuestion(null)}
          >
            Cancel
          </Button>
        </>
      ) : (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setEditingQuestion(question)}
        >
          Edit
        </Button>
      )}
      <Button
        variant="abort"
        size="sm"
        onClick={() => handleDeleteQuestion(question.id)}
      >
        Delete
      </Button>
    </div>,
  ]);

  return (
    <div>
      <Panel label="New Item" tag="///" padding="lg" className="mb-px">
        <form onSubmit={handleCreateQuestion}>
          <TextField
            name="prompt"
            label="Prompt"
            placeholder="Prompt"
            rows={3}
            required
          />
          <TextField
            name="questionText"
            label="Question Text"
            placeholder="Question Text"
            required
          />
          <TextField
            name="answers"
            label="Answers"
            placeholder="Answers"
            hint="One on each line"
            rows={4}
            required
          />
          <TextField
            name="correctAnswer"
            label="Correct Answer"
            placeholder="Correct Answer"
            required
          />
          <TextField name="hint" label="Hint" placeholder="Hint (optional)" />
          {/*
            Shown after a run is graded, and on the public /practice pages.
            Distinct from the hint, which is offered before answering and must
            not give the answer away.
          */}
          <TextField
            name="explanation"
            label="Explanation"
            rows={3}
            placeholder="Why the correct answer is correct (optional)"
            hint="Shown after grading and on the public practice pages"
          />
          <TextField
            name="points"
            label="Points"
            type="number"
            min={1}
            placeholder="Points"
            required
          />
          <TextField
            name="domain"
            label="Domain"
            placeholder="Regulations"
            hint="Optional — drives the per-domain accuracy breakdown"
          />
          <Button type="submit" variant="signal" size="md" fullWidth>
            Create Question
          </Button>
        </form>
      </Panel>

      <Panel
        label="Question Bank"
        meta={`${filteredAndSortedQuestions.length} records`}
        padding="none"
      >
        <div className="border-b border-line-hairline p-4">
          <Label className="mb-2">Search</Label>
          <input
            type="text"
            aria-label="Search questions"
            placeholder="Search questions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="block w-full border border-line-hairline bg-ink-950 px-3.5 py-3 font-mono text-sm tracking-mono text-bone-100 placeholder:text-mute-600 outline-hidden transition-fast focus:border-signal focus:shadow-glow-focus"
          />
          <div className="mt-3">
            <Checkbox
              label="Only questions worth another look"
              checked={notedOnly}
              onChange={(e) => setNotedOnly(e.target.checked)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          sortKey={sortField}
          sortDir={sortDirection}
          onSort={handleSort}
          empty={unavailable ?? "No questions match."}
        />
      </Panel>
    </div>
  );
};

export default QuestionManagement;
