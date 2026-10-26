import { createContext, useContext } from "react";
import { useAuth } from "@/context/AuthProvider";

export const StudentViewContext = createContext<{
  id: string;
  name: string;
  billingVisible: boolean;
} | null>(null);

/** A display identity only. Authentication and API permissions stay with staff. */
export function useStudentView() {
  const student = useContext(StudentViewContext);
  const { user } = useAuth();
  return {
    user: student ?? user,
    readOnly: Boolean(student),
    billingVisible: student?.billingVisible ?? true,
  };
}
