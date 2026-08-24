import type { ApiFieldError } from "../services/apiClient";

interface ErrorMessageListProps {
  errors: ApiFieldError[];
}

export function ErrorMessageList({ errors }: ErrorMessageListProps) {
  if (errors.length === 0) {
    return null;
  }
  return (
    <ul role="alert" className="error-message-list">
      {errors.map((error, index) => (
        <li key={`${error.field ?? "general"}-${index}`}>{error.message}</li>
      ))}
    </ul>
  );
}
