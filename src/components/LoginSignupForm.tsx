import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { User, Lock, Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const loginSchema = z.object({
  email: z.string().trim().email({ message: "Email inválido" }).max(255),
  password: z.string().min(6, { message: "Senha deve ter no mínimo 6 caracteres" }).max(72),
});

const signupSchema = z.object({
  fullName: z.string().trim().min(3, { message: "Nome deve ter no mínimo 3 caracteres" }).max(100),
  email: z.string().trim().email({ message: "Email inválido" }).max(255),
  password: z.string().min(6, { message: "Senha deve ter no mínimo 6 caracteres" }).max(72),
});

export default function LoginSignupForm() {
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email: loginEmail, password: loginPassword });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
      toast.success("Bem-vindo!");
      navigate("/dashboard", { replace: true });
    } catch (err: any) {
      const msg = err?.message?.includes("Invalid login")
        ? "Email ou senha incorretos."
        : err?.message || "Erro ao entrar.";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signupSchema.safeParse({
      fullName,
      email: signupEmail,
      password: signupPassword,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    try {
      await signUp(parsed.data.fullName, parsed.data.email, parsed.data.password);
      toast.success(
        "Conta criada com sucesso! Caso aprovação seja exigida, aguarde liberação de um administrador.",
      );
      setLoginEmail(parsed.data.email);
      setIsActive(false);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao cadastrar.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <style>{`
        .ls-container {
          position: relative;
          width: 850px;
          max-width: calc(100vw - 40px);
          height: 550px;
          background: #fff;
          margin: 20px;
          border-radius: 30px;
          box-shadow: 0 0 30px rgba(0, 0, 0, .2);
          overflow: hidden;
          font-family: "Poppins", system-ui, -apple-system, sans-serif;
        }
        .ls-container h1 { font-size: 36px; margin: -10px 0; color: #333; }
        .ls-toggle-panel h1 { color: #fff; }
        .ls-container p { font-size: 14.5px; margin: 15px 0; }
        .ls-form-box {
          position: absolute;
          right: 0;
          width: 50%;
          height: 100%;
          background: #fff;
          display: flex;
          align-items: center;
          color: #333;
          text-align: center;
          padding: 40px;
          z-index: 1;
          transition: .6s ease-in-out 1.2s, visibility 0s 1s;
        }
        .ls-container.active .ls-form-box { right: 50%; }
        .ls-form-box.register { visibility: hidden; }
        .ls-container.active .ls-form-box.register { visibility: visible; }
        .ls-form-box form { width: 100%; }
        .ls-input-box { position: relative; margin: 30px 0; }
        .ls-input-box input {
          width: 100%;
          padding: 13px 50px 13px 20px;
          background: #eee;
          border-radius: 8px;
          border: none;
          outline: none;
          font-size: 16px;
          color: #333;
          font-weight: 500;
        }
        .ls-input-box input::placeholder { color: #888; font-weight: 400; }
        .ls-input-box .ls-icon {
          position: absolute;
          right: 20px;
          top: 50%;
          transform: translateY(-50%);
          color: #333;
        }
        .ls-forgot-link { margin: -15px 0 15px; }
        .ls-forgot-link a { font-size: 14.5px; color: #333; cursor: pointer; }
        .ls-btn {
          width: 100%;
          height: 48px;
          background: #7494ec;
          border-radius: 8px;
          box-shadow: 0 0 10px rgba(0, 0, 0, .1);
          border: none;
          cursor: pointer;
          font-size: 16px;
          color: #fff;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .ls-btn:disabled { opacity: .7; cursor: not-allowed; }
        .ls-toggle-box { position: absolute; width: 100%; height: 100%; }
        .ls-toggle-box::before {
          content: '';
          position: absolute;
          left: -250%;
          width: 300%;
          height: 100%;
          background: #7494ec;
          border-radius: 150px;
          z-index: 2;
          transition: 1.8s ease-in-out;
        }
        .ls-container.active .ls-toggle-box::before { left: 50%; }
        .ls-toggle-panel {
          position: absolute;
          width: 50%;
          height: 100%;
          color: #fff;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          z-index: 2;
          transition: .6s ease-in-out;
          padding: 0 30px;
          text-align: center;
        }
        .ls-toggle-panel.ls-left { left: 0; transition-delay: 1.2s; }
        .ls-container.active .ls-toggle-panel.ls-left { left: -50%; transition-delay: .6s; }
        .ls-toggle-panel.ls-right { right: -50%; transition-delay: .6s; }
        .ls-container.active .ls-toggle-panel.ls-right { right: 0; transition-delay: 1.2s; }
        .ls-toggle-panel p { margin-bottom: 20px; }
        .ls-toggle-panel .ls-btn {
          width: 160px;
          height: 46px;
          background: transparent;
          border: 2px solid #fff;
          box-shadow: none;
        }
        @media screen and (max-width: 650px) {
          .ls-container { height: calc(100vh - 40px); width: calc(100vw - 40px); }
          .ls-form-box { bottom: 0; width: 100%; height: 70%; }
          .ls-container.active .ls-form-box { right: 0; bottom: 30%; }
          .ls-toggle-box::before { left: 0; top: -270%; width: 100%; height: 300%; border-radius: 20vw; }
          .ls-container.active .ls-toggle-box::before { left: 0; top: 70%; }
          .ls-container.active .ls-toggle-panel.ls-left { left: 0; top: -30%; }
          .ls-toggle-panel { width: 100%; height: 30%; }
          .ls-toggle-panel.ls-left { top: 0; }
          .ls-toggle-panel.ls-right { right: 0; bottom: -30%; }
          .ls-container.active .ls-toggle-panel.ls-right { bottom: 0; }
        }
        @media screen and (max-width: 400px) {
          .ls-form-box { padding: 20px; }
          .ls-toggle-panel h1 { font-size: 30px; }
        }
      `}</style>

      <div className={`ls-container ${isActive ? "active" : ""}`}>
        {/* Login Form */}
        <div className="ls-form-box login">
          <form onSubmit={handleLogin}>
            <h1>Entrar</h1>
            <div className="ls-input-box">
              <input
                type="email"
                placeholder="Email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
              <Mail className="ls-icon" size={20} />
            </div>
            <div className="ls-input-box">
              <input
                type="password"
                placeholder="Senha"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
              <Lock className="ls-icon" size={20} />
            </div>
            <div className="ls-forgot-link">
              <a>Esqueceu a senha?</a>
            </div>
            <button type="submit" className="ls-btn" disabled={submitting}>
              {submitting && <Loader2 size={16} className="animate-spin" />}
              Entrar
            </button>
          </form>
        </div>

        {/* Register Form */}
        <div className="ls-form-box register">
          <form onSubmit={handleSignup}>
            <h1>Cadastro</h1>
            <div className="ls-input-box">
              <input
                type="text"
                placeholder="Nome completo"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <User className="ls-icon" size={20} />
            </div>
            <div className="ls-input-box">
              <input
                type="email"
                placeholder="Email"
                autoComplete="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                required
              />
              <Mail className="ls-icon" size={20} />
            </div>
            <div className="ls-input-box">
              <input
                type="password"
                placeholder="Senha (mín. 6 caracteres)"
                autoComplete="new-password"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                required
              />
              <Lock className="ls-icon" size={20} />
            </div>
            <button type="submit" className="ls-btn" disabled={submitting}>
              {submitting && <Loader2 size={16} className="animate-spin" />}
              Cadastrar
            </button>
          </form>
        </div>

        {/* Toggle Box */}
        <div className="ls-toggle-box">
          <div className="ls-toggle-panel ls-left">
            <h1 className="text-white">Olá, bem-vindo!</h1>
            <p>Ainda não tem uma conta?</p>
            <button type="button" className="ls-btn" onClick={() => setIsActive(true)}>
              Cadastrar
            </button>
          </div>
          <div className="ls-toggle-panel ls-right">
            <h1>Bem-vindo de volta!</h1>
            <p>Já tem uma conta?</p>
            <button type="button" className="ls-btn" onClick={() => setIsActive(false)}>
              Entrar
            </button>
          </div>
        </div>
      </div>
    </>
  );
}