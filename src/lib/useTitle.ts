import { useEffect } from "react";

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | Catch Your Table` : "Catch Your Table – Book sports venues near you";
  }, [title]);
}
