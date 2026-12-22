import { TaskDrawerContext } from "@/features/tasks/context/TaskDrawerContext";
import type { PropsWithChildren } from "react";

interface TaskDrawerProviderProps extends PropsWithChildren {
  value: () => void;
}

const TaskDrawerProvider = ({ children, value }: TaskDrawerProviderProps) => (
  <TaskDrawerContext.Provider value={value}>
    {children}
  </TaskDrawerContext.Provider>
);

export default TaskDrawerProvider;
