"use client";

import { useEffect } from "react";
import { rememberClassroomVisit } from "@/lib/classroom";

/** Records a Google Classroom landing, so later pages and tabs know of it. */
export default function ClassroomVisit() {
  useEffect(rememberClassroomVisit, []);
  return null;
}
