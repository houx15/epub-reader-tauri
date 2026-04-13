import { createBrowserRouter, Navigate } from "react-router-dom";
import { HomeScreen } from "../features/library/HomeScreen";
import { ReaderScreen } from "../features/reader/ReaderScreen";

export const router = createBrowserRouter([
  { path: "/", element: <HomeScreen /> },
  { path: "/reader/:id", element: <ReaderScreen /> },
  { path: "*", element: <Navigate to="/" replace /> },
]);
