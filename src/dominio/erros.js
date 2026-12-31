/**
 * Erros de negócio. Cada subclasse carrega o status HTTP correspondente,
 * para que a camada de rotas traduza sem conhecer as regras.
 */
export class ErroDeNegocio extends Error {
  constructor(mensagem, { status = 400, codigo = 'ERRO_NEGOCIO' } = {}) {
    super(mensagem);
    this.name = new.target.name;
    this.status = status;
    this.codigo = codigo;
  }
}

export class ErroValidacao extends ErroDeNegocio {
  constructor(mensagem, codigo = 'VALIDACAO') {
    super(mensagem, { status: 400, codigo });
  }
}

export class ErroNaoAutorizado extends ErroDeNegocio {
  constructor(mensagem = 'Não autorizado.') {
    super(mensagem, { status: 401, codigo: 'NAO_AUTORIZADO' });
  }
}

export class ErroProibido extends ErroDeNegocio {
  constructor(mensagem = 'Acesso negado para este perfil.') {
    super(mensagem, { status: 403, codigo: 'PROIBIDO' });
  }
}

export class ErroNaoEncontrado extends ErroDeNegocio {
  constructor(mensagem = 'Registro não encontrado.') {
    super(mensagem, { status: 404, codigo: 'NAO_ENCONTRADO' });
  }
}

export class ErroConflito extends ErroDeNegocio {
  constructor(mensagem, codigo = 'CONFLITO') {
    super(mensagem, { status: 409, codigo });
  }
}

export class ErroIndisponivel extends ErroDeNegocio {
  constructor(mensagem, codigo = 'INDISPONIVEL') {
    super(mensagem, { status: 503, codigo });
  }
}
