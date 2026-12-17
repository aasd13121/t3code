import { ListTodoIcon } from "lucide-react";
import { msg, mSource } from "gt-react";

import type { PanelModule } from "../panelModule";

export const sharedTasksModule = {
  id: "shared-tasks",
  title: mSource(msg("Task board")),
  icon: ListTodoIcon,
  load: () => import("./SharedTasksPanel"),
} satisfies PanelModule;
