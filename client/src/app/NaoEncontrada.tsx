// "Página não encontrada": o endereço que não existe, e as páginas que a pessoa não pode ver (a
// administração, para quem não administra, responde a mesma coisa).
import { Link } from 'react-router';

export function NaoEncontrada() {
  return (
    <div className="wrap" style={{ paddingTop: 64 }}>
      <h1 className="h2">Página não encontrada</h1>
      <p className="muted">
        <Link to="/">Voltar para a Central</Link>
      </p>
    </div>
  );
}
