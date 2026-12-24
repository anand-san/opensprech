/** Where the event in somebody's calendar leads: the sheet of their latest rehearsal for it. */
import { useQuery } from "@tanstack/react-query";
import { Navigate, useParams } from "react-router";

import { LoadError, PageSkeleton } from "../components/bits.tsx";
import { appointmentQuery } from "../lib/queries.ts";

export function AppointmentPage() {
  const { id = "" } = useParams();
  const { data, error, refetch } = useQuery(appointmentQuery(id));
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!data) return <PageSkeleton />;
  // Without a sheet, Today says what there is to do
  return <Navigate to={data.sheetId ? `/app/talk/${data.sheetId}/sheet` : "/app"} replace />;
}
