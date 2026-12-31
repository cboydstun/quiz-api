"use client";

import React, { useState, useMemo } from "react";
import { questionNotes } from "@/lib/question-checks";
import type { Question } from "@/types";
import {
  Checkbox,
  DataTable,
  Label,
  Panel,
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
const COLUMNS: { label: string; field: SortField }[] = [
  { label: "Prompt", field: "prompt" },
  { label: "Question Text", field: "questionText" },
  { label: "Answers", field: "answers" },
  { label: "Correct Answer", field: "correctAnswer" },
  { label: "Hint", field: "hint" },
  { label: "Explanation", field: "explanation" },
  { label: "Points", field: "points" },
  { label: "Domain", field: "domain" },
  { label: "Created By", field: "createdBy" },
];

/** What a question holds, in the order of the table. */
const FIELDS = [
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
const SEARCHED = [...FIELDS, "createdBy"] as const;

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
  questionsData?: { questions: Question[] | null };
  /** Shown in the table while there are no questions to show. */
  unavailable?: string;
}

const QuestionManagement: React.FC<QuestionManagementProps> = ({
  questionsData,
  unavailable,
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

  const filteredAndSortedQuestions = useMemo(() => {
    const filtered = (questionsData?.questions ?? []).filter((question) => {
      if (notedOnly && questionNotes(question).length === 0) return false;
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
  }, [questionsData, searchQuery, sortField, sortDirection, notedOnly]);

  const renderCell = (
    question: Question,
    field: (typeof FIELDS)[number],
  ): React.ReactNode => {
    if (field === "questionText")
      return (
        <React.Fragment key={field}>
          {question.questionText}
          <Notes question={question} />
        </React.Fragment>
      );
    if (field === "answers")
      return (
        <ul key={field} className="m-0 list-none p-0">
          {question.answers.map((answer) => (
            <li key={answer}>{answer}</li>
          ))}
        </ul>
      );
    if (field === "domain" && !question.domain)
      return (
        <span
          key={field}
          className="font-mono text-3xs uppercase tracking-label text-mute-500"
        >
          Unassigned
        </span>
      );
    return textOf(question, field);
  };

  const columns: DataTableColumn[] = COLUMNS.map(({ label, field }) => ({
    label,
    sortKey: field,
  }));

  const rows = filteredAndSortedQuestions.map((question) => [
    ...FIELDS.map((field) => renderCell(question, field)),
    question.createdBy?.username ?? "—",
  ]);

  return (
    <div>
      <p className="m-0 mb-6 max-w-narrow text-sm text-mute-400">
        The bank is locked to its cited sources, so questions cannot be changed
        here. A correction goes through the repository, with the words of the
        source it relies on.
      </p>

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
