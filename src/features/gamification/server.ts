// gamification/server.ts (khusus server, tidak lewat barrel agar tidak membuat siklus dengan attendance)
import "server-only";

export { loadStudentStats } from "./services/student-stats.service";