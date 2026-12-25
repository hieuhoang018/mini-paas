import { notFound } from "next/navigation";

/** Unknown addresses get the dashboard's own not-found page, inside the signed-in shell. */
export default function Missing() {
  notFound();
}
