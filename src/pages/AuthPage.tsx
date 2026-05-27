import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import LoginSignupForm from "@/components/LoginSignupForm";

export default function AuthPage() {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    document.title = "Entrar | Ad Manager Hub";
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <LoginSignupForm />
    </div>
  );
}
