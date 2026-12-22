import { TaskDrawerContext } from "@/features/tasks/context/TaskDrawerContext";
import { useContext } from "react";

const useOpenTaskDrawer = () => useContext(TaskDrawerContext);

export default useOpenTaskDrawer;
