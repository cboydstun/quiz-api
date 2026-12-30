"use client";

import { useEffect } from "react";
import { rememberClassroomVisit } from "@/lib/classroom";

/** Records a Google Classroom landing for the rest of the browser session. */
export default function ClassroomVisit() {
  useEffect(rememberClassroomVisit, []);
  return null;
}
