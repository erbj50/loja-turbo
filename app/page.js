"use client";

import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, onValue, get, orderByKey, query, set, remove, runTransaction } from 'firebase/database';
import { getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyDGhUFNj6Mx7l-sgb99_QzFSlDVQPIwp1c",
  authDomain: "ultilidades-2000.firebaseapp.com",
  databaseURL: "https://ultilidades-2000-default-rtdb.firebaseio.com",
  projectId: "ultilidades-2000",
  storageBucket: "ultilidades-2000.firebasestorage.app",
  messagingSenderId: "1078095580358",
  appId: "1:1078095580358:web:5c599ef46b6a3cbc3cdbc7"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

const NUMERO_WHATSAPP_LOJA = "5567992072689";
const PRODUTOS_POR_PAGINA = 8;
const EMAIL_ADMIN_PERMITIDO = "erbjbjturbo@gmail.com";
const SEGUNDOS_PARA_ABRIR_ADMIN = 3;
const IMG_PLACEHOLDER = "https://images.unsplash.com/photo-1531403009284-440f080d1e12?q=80&w=500&auto=format&fit=crop";

const TEXTURA_TITULO = "/tud-1.gif";
const TEXTURA_SUBTITULO = "/tud.gif";

const BACKGROUND_GIFS = Array.from({ length: 20 }, (_, i) => `/img-bg/tud-${i + 1}.gif`);

const LOJA_INFO_PADRAO = { nome: "Minha Loja", subtitulo: "Vitrine Digital", cnpj: "", linkLoja: "" };

function ImagemAjustada({ src, alt, className = "" }) {
  return (
    <div className={`relative w-full h-full bg-slate-950 flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={src || IMG_PLACEHOLDER}
        alt={alt || ""}
        loading="lazy"
        className="max-w-full max-h-full w-auto h-auto object-contain transition-transform duration-500 group-hover:scale-[1.04]"
      />
    </div>
  );
}

function Spinner({ className = "" }) {
  return (
    <div className={`inline-block h-4 w-4 rounded-full border-2 border-slate-600 border-t-orange-400 animate-spin ${className}`} />
  );
}

export default function Page() {
  const [view, setView] = useState('vitrine');
  const [isDono, setIsDono] = useState(false);
  const [lojaInfo, setLojaInfo] = useState({ nome: 'Carregando...', subtitulo: '...', cnpj: '', linkLoja: '' });

  const [bgIndex, setBgIndex] = useState(0);
  const [todosProdutos, setTodosProdutos] = useState([]);
  const [produtosExibidos, setProdutosExibidos] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [loading, setLoading] = useState(false);
  const [temMais, setTemMais] = useState(true);

  const [usuarioAtual, setUsuarioAtual] = useState(null);
  const [mostrarCadastroModal, setMostrarCadastroModal] = useState(false);
  const [produtoPendenteParaAbrir, setProdutoPendenteParaAbrir] = useState(null);

  const [modalProduto, setModalProduto] = useState(null);
  const [etapaCompra, setEtapaCompra] = useState('detalhes');
  const [quantidadeCompra, setQuantidadeCompra] = useState(1);
  const [enviandoPedido, setEnviandoPedido] = useState(false);

  const [estoqueCompleto, setEstoqueCompleto] = useState({});
  const [filtroDashboard, setFiltroDashboard] = useState("todos");
  const [balancoContabil, setBalancoContabil] = useState({});

  const [formCheckout, setFormCheckout] = useState({
    endereco: '', numeroCasa: '', horaDe: '10:00', horaAte: '12:00', whatsappCliente: ''
  });

  // Campos administrativos do produto, incluindo o controle de estoque
  const [adminForm, setAdminForm] = useState({
    id: '1', titulo: '', descricao: '', valor: '', estoque: '0'
  });
  const [previewImg, setPreviewImg] = useState(IMG_PLACEHOLDER);
  const [imagemBlob, setImagemBlob] = useState(null);
  const [adminLog, setAdminLog] = useState({ texto: '', classe: 'text-gray-400' });
  const [listaRodapeAdmin, setListaRodapeAdmin] = useState([]);
  const [salvandoIdentidade, setSalvandoIdentidade] = useState(false);

  const scrollContainerRef = useRef(null);
  const isScrollingRef = useRef(false);
  const fileInputRef = useRef(null);
  const arrasteRef = useRef({ arrastando: false, moveu: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const headerRef = useRef(null);
  const [alturaHeader, setAlturaHeader] = useState(0);
  const holdTimeoutRef = useRef(null);

  const totalItensCadastradosNoEstoque = Object.values(estoqueCompleto).filter(qtd => qtd > 0).length;

  useEffect(() => {
    const intervalo = setInterval(() => {
      setBgIndex((prevIndex) => (prevIndex + 1) % BACKGROUND_GIFS.length);
    }, 10000);
    return () => clearInterval(intervalo);
  }, []);

  useEffect(() => {
    const configRef = ref(db, 'configuracao_loja');
    onValue(configRef, (snap) => {
      if (snap.exists()) {
        setLojaInfo({ ...LOJA_INFO_PADRAO, ...snap.val() });
      } else {
        setLojaInfo(LOJA_INFO_PADRAO);
      }
    });

    carregarListaGeral();
    carregarEstoqueEDashboard();

    const unsubscribeAuth = onAuthStateChanged(auth, async (usuarioLogado) => {
      if (!usuarioLogado) {
        setIsDono(false);
        setUsuarioAtual(null);
        return;
      }

      const dadosUsuario = {
        uid: usuarioLogado.uid,
        nome: usuarioLogado.displayName || 'Cliente',
        email: usuarioLogado.email || '',
        foto: usuarioLogado.photoURL || ''
      };

      setUsuarioAtual(dadosUsuario);

      if (usuarioLogado.email === EMAIL_ADMIN_PERMITIDO) {
        setIsDono(true);
      }

      await set(ref(db, `usuarios/${usuarioLogado.uid}`), {
        ...dadosUsuario,
        ultimoAcesso: Date.now()
      });
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (usuarioAtual && produtoPendenteParaAbrir) {
      const prod = produtoPendenteParaAbrir;
      setProdutoPendenteParaAbrir(null);
      handleAbrirProduto(prod);
    }
  }, [usuarioAtual, produtoPendenteParaAbrir]);

  useEffect(() => {
    const medirHeader = () => {
      if (headerRef.current) setAlturaHeader(headerRef.current.offsetHeight);
    };
    medirHeader();
    window.addEventListener('resize', medirHeader);
    const timeoutId = setTimeout(medirHeader, 300);
    return () => {
      window.removeEventListener('resize', medirHeader);
      clearTimeout(timeoutId);
    };
  }, [lojaInfo, view]);

  const carregarListaGeral = () => {
    setLoading(true);
    const produtosRef = query(ref(db, 'produtos'), orderByKey());
    onValue(produtosRef, (snap) => {
      const lista = [];
      if (snap.exists()) {
        snap.forEach((filho) => {
          const dadosItemReal = filho.val();
          const dadosId = dadosItemReal && dadosItemReal.id ? Number(dadosItemReal.id) : Number(filho.key);
          lista.push({ ...dadosItemReal, id: dadosId });
        });
      }
      setTodosProdutos(lista);
      setListaRodapeAdmin(lista);
      renderizarPagina(lista, 1);
      setLoading(false);
    }, (error) => {
      console.error(error);
      setLoading(false);
    });
  };

  const carregarEstoqueEDashboard = () => {
    onValue(ref(db, 'estoque'), (snap) => {
      if (snap.exists()) setEstoqueCompleto(snap.val());
    });
    onValue(ref(db, 'contabilidade'), (snap) => {
      if (snap.exists()) setBalancoContabil(snap.val());
    });
  };

  const renderizarPagina = (listaCompleta, numeroPagina) => {
    if (!listaCompleta || listaCompleta.length === 0) {
      setProdutosExibidos([]);
      setTemMais(false);
      return;
    }
    const fim = numeroPagina * PRODUTOS_POR_PAGINA;
    const fatiados = listaCompleta.slice(0, fim);
    setProdutosExibidos(fatiados);
    if (fim >= listaCompleta.length) {
      setTemMais(false);
    }
  };

  const handleScroll = () => {
    if (!scrollContainerRef.current || loading || !temMais || isScrollingRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    if (scrollHeight - scrollTop <= clientHeight + 50) {
      isScrollingRef.current = true;
      setLoading(true);
      setTimeout(() => {
        const novaPagina = pagina + 1;
        setPagina(novaPagina);
        renderizarPagina(todosProdutos, novaPagina);
        setLoading(false);
        isScrollingRef.current = false;
      }, 400);
    }
  };

  const iniciarPressionarTitulo = () => {
    if (holdTimeoutRef.current) return;
    const duracaoMs = SEGUNDOS_PARA_ABRIR_ADMIN * 1000;

    holdTimeoutRef.current = setTimeout(() => {
      setIsDono(true);
      setView('admin_menu');
      pararPressionarTitulo();
    }, duracaoMs);
  };

  const pararPressionarTitulo = () => {
    if (holdTimeoutRef.current) {
      clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
  };

  const handleFazerLoginGoogle = async () => {
    try {
      const provedor = new GoogleAuthProvider();
      await signInWithPopup(auth, provedor);
      setMostrarCadastroModal(false);
    } catch (err) {
      console.error("Erro ao autenticar:", err);
      alert("Não foi possível conectar com o Google. Tente novamente.");
    }
  };

  const handleFileChange = (e) => {
    const arquivo = e.target.files[0];
    if (arquivo) {
      setImagemBlob(arquivo);
      setPreviewImg(URL.createObjectURL(arquivo));
    }
  };

  const handleGridMouseDown = (e) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    arrasteRef.current = {
      arrastando: true,
      moveu: false,
      startX: e.pageX,
      startY: e.pageY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop
    };
  };

  const handleGridMouseMove = (e) => {
    const el = scrollContainerRef.current;
    const estado = arrasteRef.current;
    if (!estado.arrastando || !el) return;
    const deltaX = e.pageX - estado.startX;
    const deltaY = e.pageY - estado.startY;
    if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) {
      estado.moveu = true;
    }
    el.scrollLeft = estado.scrollLeft - deltaX;
    el.scrollTop = estado.scrollTop - deltaY;
  };

  const handleGridMouseUpOuLeave = () => {
    arrasteRef.current.arrastando = false;
  };

  const handleClicarNoCard = (prod) => {
    if (!usuarioAtual) {
      setProdutoPendenteParaAbrir(prod);
      setMostrarCadastroModal(true);
      return;
    }
    handleAbrirProduto(prod);
  };

  const handleAbrirProduto = (prod) => {
    setEtapaCompra('detalhes');
    setQuantidadeCompra(1);
    setFormCheckout({
      endereco: '', numeroCasa: '', horaDe: '10:00', horaAte: '12:00', whatsappCliente: ''
    });
    setModalProduto(prod);
  };

  const handleEnviarPedidoWhatsApp = async () => {
    const { endereco, numeroCasa, horaDe, horaAte, whatsappCliente } = formCheckout;
    if (!endereco.trim() || !numeroCasa.trim() || !whatsappCliente.trim()) {
      alert("Por favor, preencha o endereço, número e seu WhatsApp!");
      return;
    }

    const produtoId = modalProduto.id;
    const estoqueRef = ref(db, `estoque/${produtoId}`);

    setEnviandoPedido(true);
    try {
      let transacaoValida = true;

      await runTransaction(estoqueRef, (currentEstoque) => {
        const estoqueAtual = currentEstoque || 0;
        if (estoqueAtual < quantidadeCompra) {
          transacaoValida = false;
          return;
        }
        return estoqueAtual - quantidadeCompra;
      });

      if (!transacaoValida) {
        alert("Ops! A quantidade selecionada não está mais disponível no estoque.");
        setEnviandoPedido(false);
        return;
      }

      const agora = new Date();
      const dia = String(agora.getDate()).padStart(2, '0');
      const mes = String(agora.getMonth() + 1).padStart(2, '0');
      const ano = agora.getFullYear();
      const dataFormatada = `${dia}/${mes}/${ano}`;
      const horaFormatada = agora.toLocaleTimeString('pt-BR');
      const valorTotalVenda = parseFloat(modalProduto.valor.replace(',', '.')) * quantidadeCompra;

      const contabilidadeRef = ref(db, `contabilidade/${ano}/${mes}/${dia}/${produtoId}_${Date.now()}`);
      await set(contabilidadeRef, {
        produtoId: produtoId,
        titulo: modalProduto.titulo,
        quantidadeVendida: quantidadeCompra,
        valorUnitario: modalProduto.valor,
        totalFaturado: valorTotalVenda.toFixed(2),
        horario: horaFormatada
      });

      const quebra = "%0A";
      const linhaDivisoria = "▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬";

      let textoNota =
        `🧾 *NOTA DE PEDIDO*${quebra}` +
        `🏪 *${lojaInfo.nome}*${quebra}` +
        `📅 *Data:* ${dataFormatada}   ⏰ *Hora:* ${horaFormatada}${quebra}` +
        `${linhaDivisoria}${quebra}${quebra}` +
        `👤 *Cliente:* ${usuarioAtual?.nome}${quebra}` +
        `📞 *WhatsApp:* ${whatsappCliente}${quebra}${quebra}` +
        `📦 *Produto:* ${modalProduto.titulo}${quebra}` +
        `🔢 *Quantidade:* ${String(quantidadeCompra).padStart(3, '0')}${quebra}` +
        `💰 *Valor Total:* R$ ${valorTotalVenda.toFixed(2)}${quebra}${quebra}` +
        `📍 *Endereço de Entrega:*${quebra}${endereco}, Nº ${numeroCasa}${quebra}${quebra}` +
        `⏰ *Horário Preferencial:* Das ${horaDe} às ${horaAte}${quebra}${quebra}` +
        `🖼️ *Foto do Produto:*${quebra}${modalProduto.imagemUrl}`;

      if (lojaInfo.linkLoja && lojaInfo.linkLoja.trim()) {
        textoNota += `${quebra}${quebra}🔗 *Confira nossa loja completa:*${quebra}${lojaInfo.linkLoja.trim()}`;
      }

      const urlFinal = `https://api.whatsapp.com/send?phone=${NUMERO_WHATSAPP_LOJA}&text=${textoNota}`;
      window.open(urlFinal, '_blank');
      setModalProduto(null);

    } catch (error) {
      console.error("Erro na transação de estoque:", error);
      alert("Houve um erro ao processar a baixa do produto. Tente novamente.");
    } finally {
      setEnviandoPedido(false);
    }
  };

  const handleAlterarEstoqueDashboard = async (id, novoValor) => {
    const qtd = parseInt(novoValor) || 0;
    await set(ref(db, `estoque/${id}`), qtd);
  };

  const handleAtualizarLetreiro = async () => {
    if (!lojaInfo.nome.trim()) return alert("Insira o nome principal!");
    setSalvandoIdentidade(true);
    try {
      await set(ref(db, 'configuracao_loja'), {
        nome: lojaInfo.nome,
        subtitulo: lojaInfo.subtitulo,
        cnpj: (lojaInfo.cnpj || '').trim(),
        linkLoja: (lojaInfo.linkLoja || '').trim()
      });
      setAdminLog({ texto: "✅ Identidade da loja atualizada com sucesso!", classe: "text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 py-2 rounded-xl text-center" });
    } finally {
      setSalvandoIdentidade(false);
    }
  };

  const handleSalvarProdutoAdmin = async () => {
    const { id, titulo, descricao, valor, estoque } = adminForm;
    if (!id || !titulo || !valor) {
      setAdminLog({ texto: "⚠️ Preencha os campos obrigatórios!", classe: "text-rose-400 bg-rose-500/10 border border-rose-500/20 py-2 rounded-xl text-center" });
      return;
    }

    setAdminLog({ texto: "⏳ Enviando imagem para o Cloudflare R2...", classe: "text-amber-400 bg-amber-500/10 border border-amber-500/20 py-2 rounded-xl animate-pulse text-center" });
    let urlImagemFinal = previewImg;

    if (imagemBlob) {
      const formData = new FormData();
      formData.append('file', imagemBlob);
      formData.append('id', id); // ID enviado junto para o R2 usar como chave fixa

      try {
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const dados = await res.json();
        if (dados.success && dados.url) {
          // cache-buster: a URL do R2 é sempre a mesma pro mesmo id, então força atualização visual
          urlImagemFinal = `${dados.url}?v=${Date.now()}`;
        } else {
          setAdminLog({ texto: `❌ Erro R2: ${dados.error || "Falha"}`, classe: "text-rose-400 bg-rose-500/10 border border-rose-500/20 py-2 rounded-xl text-center" });
          return;
        }
      } catch (err) {
        setAdminLog({ texto: "❌ Erro de rede.", classe: "text-rose-400 bg-rose-500/10 border border-rose-500/20 py-2 rounded-xl text-center" });
        return;
      }
    }

    await set(ref(db, `produtos/${id}`), {
      id: parseInt(id), titulo, descricao, valor, imagemUrl: urlImagemFinal
    });

    const estoqueNumerico = parseInt(estoque) || 0;
    await set(ref(db, `estoque/${id}`), estoqueNumerico);

    setAdminLog({ texto: "✨ Item e estoque salvos com sucesso!", classe: "text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 py-2 rounded-xl text-center" });
    setImagemBlob(null);
    setAdminForm({ id: String(parseInt(id) + 1), titulo: '', descricao: '', valor: '', estoque: '0' });
    setPreviewImg(IMG_PLACEHOLDER);
  };

  // Busca o produto e o estoque direto no Firebase pelo ID clicado, garantindo dados sempre atualizados
  const carregarItemParaEdicao = async (prod) => {
    setAdminLog({ texto: `⏳ Buscando dados do produto #${prod.id}...`, classe: "text-amber-400 bg-amber-500/10 border border-amber-500/20 py-2 rounded-xl animate-pulse text-center" });
    try {
      const produtoSnap = await get(ref(db, `produtos/${prod.id}`));
      const estoqueSnap = await get(ref(db, `estoque/${prod.id}`));

      const dadosProduto = produtoSnap.exists() ? produtoSnap.val() : prod;
      const qtdEstoqueAtual = estoqueSnap.exists() ? estoqueSnap.val() : 0;

      setAdminForm({
        id: String(dadosProduto.id ?? prod.id),
        titulo: dadosProduto.titulo || '',
        descricao: dadosProduto.descricao || '',
        valor: dadosProduto.valor || '',
        estoque: String(qtdEstoqueAtual)
      });
      setPreviewImg(dadosProduto.imagemUrl || IMG_PLACEHOLDER);
      setImagemBlob(null);
      setAdminLog({ texto: `📝 Editando produto #${dadosProduto.id ?? prod.id}`, classe: "text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 py-2 rounded-xl text-center" });
    } catch (err) {
      console.error("Erro ao carregar produto para edição:", err);
      setAdminLog({ texto: "❌ Erro ao buscar dados do produto.", classe: "text-rose-400 bg-rose-500/10 border border-rose-500/20 py-2 rounded-xl text-center" });
    }
  };

  const calcularTotalContabil = () => {
    let total = 0;
    if (!balancoContabil) return 0;
    const percorrerObjeto = (obj) => {
      for (const key in obj) {
        if (typeof obj[key] === 'object' && obj[key] !== null) {
          percorrerObjeto(obj[key]);
        } else if (key === 'totalFaturado') {
          total += parseFloat(obj[key]) || 0;
        }
      }
    };
    percorrerObjeto(balancoContabil);
    return total;
  };

  return (
    <div
      className="min-h-screen w-full text-gray-100 font-sans antialiased transition-all duration-1000 ease-in-out"
      style={{
        backgroundImage: `linear-gradient(to top right, rgba(11, 63, 206, 0.61), rgba(8, 64, 194, 0.54), rgba(8, 30, 92, 0.96)), url(${BACKGROUND_GIFS[bgIndex]})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {view === 'vitrine' && (
        <div className="w-full h-screen flex flex-col overflow-hidden">
          <header ref={headerRef} className="fixed top-0 left-0 right-0 z-40 bg-slate-950/85 backdrop-blur-xl border-b border-slate-800/60 shadow-[0_4px_30px_rgba(0,0,0,0.4)]">
            <div className="mx-4 sm:mx-6 lg:mx-10 my-2 p-3 sm:p-4 border border-slate-800/60 rounded-3xl text-center relative overflow-hidden bg-gradient-to-b from-slate-900/60 to-slate-950/60 shadow-inner">
              <h1
                onMouseDown={iniciarPressionarTitulo} onMouseUp={pararPressionarTitulo} onMouseLeave={pararPressionarTitulo}
                onTouchStart={iniciarPressionarTitulo} onTouchEnd={pararPressionarTitulo}
                className="cursor-pointer select-none text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight uppercase leading-none"
                style={{
                  backgroundImage: `url(${TEXTURA_TITULO})`, backgroundSize: 'cover', backgroundPosition: 'center',
                  WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent',
                  WebkitTextStroke: '1.5px rgba(249,115,22,0.5)', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.35))',
                  margin: 0, top: 0
                }}
              >
                {lojaInfo.nome || "TURBO"}
              </h1>
              <p
                className="text-base sm:text-xl font-black tracking-widest uppercase"
                style={{
                  backgroundImage: `url(${TEXTURA_SUBTITULO})`, backgroundSize: 'cover', backgroundPosition: 'center',
                  WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent',
                  WebkitTextStroke: '0.75px rgba(6, 33, 212, 0.5)',
                  marginTop: '5px', top: 0
                }}
              >
                {lojaInfo.subtitulo || "DIGITAL"}
              </p>
              {lojaInfo.cnpj && lojaInfo.cnpj.trim() !== '' && (
                <p
                  className="text-[10px] sm:text-[11px] text-slate-500 font-mono tracking-widest opacity-60 select-none"
                  style={{ marginTop: '5px', top: 0 }}
                >
                  CNPJ {lojaInfo.cnpj}
                </p>
              )}
            </div>
          </header>

          <div
            ref={scrollContainerRef} onScroll={handleScroll} onMouseDown={handleGridMouseDown} onMouseMove={handleGridMouseMove}
            onMouseUp={handleGridMouseUpOuLeave} onMouseLeave={handleGridMouseUpOuLeave}
            style={{ paddingTop: alturaHeader }}
            className="flex-1 min-h-0 px-4 sm:px-6 lg:px-10 pb-4 sm:pb-6 lg:pb-10 overflow-y-auto overflow-x-auto select-none"
          >
            {produtosExibidos.length === 0 && !loading ? (
              <div className="flex flex-col items-center justify-center h-full text-center gap-3 opacity-60">
                <span className="text-4xl">🛒</span>
                <p className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Nenhum produto disponível no momento</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5">
                {produtosExibidos.map((prod, index) => {
                  const estoqueProd = estoqueCompleto[prod.id] || 0;
                  return (
                    <div key={`${prod.id}-${index}`} onClick={() => handleClicarNoCard(prod)} className="group bg-gradient-to-b from-slate-800/40 to-slate-900/60 border border-slate-700/40 hover:border-orange-500/50 rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all duration-300 shadow-md hover:shadow-xl hover:shadow-orange-950/30 hover:-translate-y-1 relative">
                      <span className="absolute top-2 left-2 bg-slate-950/80 backdrop-blur-sm text-cyan-400 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md z-10 border border-slate-700/60">
                        #{prod.id}
                      </span>
                      {estoqueProd <= 0 && (
                        <div className="absolute top-2 right-2 bg-rose-600/90 backdrop-blur-sm text-[9px] uppercase font-bold px-2 py-0.5 rounded-md z-10 shadow-md tracking-wider">Esgotado</div>
                      )}
                      <div className="w-full aspect-square relative">
                        <ImagemAjustada src={prod.imagemUrl} alt={prod.titulo} />
                      </div>
                      <div className="p-3 flex flex-col flex-1 justify-between bg-slate-900/50 backdrop-blur-sm border-t border-slate-800/50 gap-1">
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-slate-200 line-clamp-1">{prod.titulo}</h3>
                          {prod.descricao && (
                            <p className="text-[10px] sm:text-xs text-slate-400 line-clamp-2 mt-0.5 leading-tight">{prod.descricao}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <p className="text-sm sm:text-base font-black text-orange-400 font-mono tracking-tight">R$ {prod.valor}</p>
                          <span className="text-[10px] font-mono text-slate-400 bg-slate-950/70 px-1.5 py-0.5 rounded border border-slate-800/80">
                            {String(estoqueProd).padStart(4, '0')} Unid.
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {loading && produtosExibidos.length > 0 && (
              <div className="flex justify-center py-6">
                <Spinner />
              </div>
            )}
          </div>
        </div>
      )}

      {/* MENU DE SELEÇÃO DO ADMINISTRADOR */}
      {view === 'admin_menu' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 p-7 rounded-3xl max-w-sm w-full text-center space-y-4 shadow-2xl">
            <h2 className="text-lg font-black tracking-wider text-orange-400 uppercase">Painel de Controle Adm</h2>
            <p className="text-xs text-slate-400">Escolha o módulo operacional para prosseguir:</p>
            <div className="flex flex-col gap-3 pt-2">
              <button onClick={() => setView('admin_edit')} className="w-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 py-3 rounded-xl font-bold uppercase text-xs text-white shadow-lg tracking-wide transition-all duration-200 hover:scale-[1.02] active:scale-95">
                ⚙️ Admin Edit — Produtos & Identidade
              </button>
              <button onClick={() => setView('dashboard')} className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 py-3 rounded-xl font-bold uppercase text-xs text-white shadow-lg tracking-wide transition-all duration-200 hover:scale-[1.02] active:scale-95">
                📈 Dashboard — Estoque & Contas
              </button>
              <button onClick={() => setView('vitrine')} className="text-xs text-slate-500 hover:text-slate-300 pt-2 underline transition">
                Voltar para a Vitrine
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TELA: ADMIN EDIT (EDIÇÕES VISUAIS) */}
      {view === 'admin_edit' && (
        <div className="w-full min-h-screen flex flex-col lg:flex-row p-4 sm:p-8 gap-6 sm:gap-8 bg-slate-950/40 backdrop-blur-md">
          <div className="w-full lg:w-[420px] flex flex-col gap-4">
            <button onClick={() => setView('admin_menu')} className="bg-slate-800 p-3 rounded-xl text-xs font-bold uppercase border border-slate-700 hover:bg-slate-700 transition">⬅️ Menu de Opções</button>
            <div className="relative w-full aspect-square rounded-3xl bg-slate-950 flex items-center justify-center cursor-pointer overflow-hidden border border-slate-800 hover:border-orange-500/50 transition" onClick={() => fileInputRef.current.click()}>
              <ImagemAjustada src={previewImg} alt="Preview" />
              <div className="absolute bottom-0 inset-x-0 bg-slate-950/80 backdrop-blur-sm text-[10px] uppercase font-bold tracking-widest text-slate-300 text-center py-1.5">
                Clique para trocar a imagem
              </div>
              <input type="file" ref={fileInputRef} accept="image/*" onChange={handleFileChange} className="hidden" />
            </div>
            <div className="flex gap-2 overflow-x-auto p-2 bg-slate-900 rounded-xl border border-slate-800">
              {listaRodapeAdmin.map((prod, idx) => (
                <div
                  key={idx}
                  onClick={() => carregarItemParaEdicao(prod)}
                  className="relative w-20 h-20 shrink-0 rounded-lg overflow-hidden border border-slate-700 cursor-pointer hover:border-orange-500 transition"
                >
                  <ImagemAjustada src={prod.imagemUrl} />
                  <span className="absolute bottom-0 right-0 bg-slate-950/90 text-orange-400 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-tl-md">
                    #{prod.id}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex-1 space-y-4 max-w-xl">
            <div className={adminLog.classe}>{adminLog.texto || "Modo Edição de Vitrine Ativo"}</div>

            <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3">
              <p className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Identidade da Loja</p>
              <input type="text" value={lojaInfo.nome} onChange={(e) => setLojaInfo({ ...lojaInfo, nome: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500/60 transition" placeholder="Nome Principal" />
              <input type="text" value={lojaInfo.subtitulo} onChange={(e) => setLojaInfo({ ...lojaInfo, subtitulo: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500/60 transition" placeholder="Subtítulo" />

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">CNPJ (exibido discretamente na vitrine)</label>
                <input
                  type="text"
                  value={lojaInfo.cnpj || ''}
                  onChange={(e) => setLojaInfo({ ...lojaInfo, cnpj: e.target.value })}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono text-gray-100 outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500/60 transition"
                  placeholder="00.000.000/0000-00"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Link da Loja (incluído na nota do WhatsApp)</label>
                <input
                  type="url"
                  value={lojaInfo.linkLoja || ''}
                  onChange={(e) => setLojaInfo({ ...lojaInfo, linkLoja: e.target.value })}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500/60 transition"
                  placeholder="https://minhaloja.com"
                />
              </div>

              <button onClick={handleAtualizarLetreiro} disabled={salvandoIdentidade} className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 disabled:cursor-not-allowed transition py-2.5 rounded-lg text-xs font-bold text-white uppercase flex items-center justify-center gap-2">
                {salvandoIdentidade ? <><Spinner /> Salvando...</> : "Atualizar Identidade da Loja"}
              </button>
            </div>

            <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3">
              <p className="text-xs font-bold text-orange-400 uppercase tracking-wider">Cadastro / Edição de Produto</p>
              <input type="number" value={adminForm.id} onChange={(e) => setAdminForm({ ...adminForm, id: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500/60 transition" placeholder="ID do Produto" />
              <input type="text" value={adminForm.titulo} onChange={(e) => setAdminForm({ ...adminForm, titulo: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500/60 transition" placeholder="Título" />
              <textarea value={adminForm.descricao} onChange={(e) => setAdminForm({ ...adminForm, descricao: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500/60 transition" placeholder="Descrição" />
              <input type="text" value={adminForm.valor} onChange={(e) => setAdminForm({ ...adminForm, valor: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500/60 transition" placeholder="Valor (R$)" />

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Quantidade em Estoque</label>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min="0"
                    max="9999"
                    value={adminForm.estoque}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setAdminForm({ ...adminForm, estoque: String(val > 9999 ? 9999 : val) });
                    }}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono font-bold text-orange-400 pr-20 outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500/60 transition"
                    placeholder="0000"
                  />
                  <div className="absolute right-3 text-xs font-mono font-bold text-slate-500 pointer-events-none">
                    Unid.
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 font-mono">Formatado como: {String(adminForm.estoque || 0).padStart(4, '0')} Unid.</p>
              </div>

              <button onClick={handleSalvarProdutoAdmin} className="w-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 transition-all duration-200 hover:scale-[1.01] active:scale-95 py-3 rounded-lg text-xs font-bold text-white uppercase tracking-wide shadow-lg mt-2">💾 Guardar Item e Estoque</button>
            </div>
          </div>
        </div>
      )}

      {/* TELA: DASHBOARD CONTÁBIL E ESTOQUE COMPLETO (ID 1 A 2000) */}
      {view === 'dashboard' && (
        <div className="w-full min-h-screen p-4 sm:p-8 bg-slate-950/80 backdrop-blur-xl flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <button onClick={() => setView('admin_menu')} className="bg-slate-800 px-4 py-2 rounded-xl text-xs font-bold uppercase border border-slate-700 hover:bg-slate-700 transition">⬅️ Voltar ao Menu</button>
              <h2 className="text-xl sm:text-2xl font-black uppercase text-cyan-400 mt-2 tracking-tight">Balanço Contábil & Estoque Realtime</h2>
              <p className="text-xs font-mono text-slate-400 mt-1">
                Ativos Globais: <span className="text-orange-400 font-bold">Quant: {totalItensCadastradosNoEstoque}/2000</span>
              </p>
            </div>
            <div className="bg-gradient-to-br from-emerald-500/20 to-teal-600/10 border border-emerald-500/30 p-4 rounded-2xl text-right shadow-lg">
              <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-widest block">Balanço Real de Vendas</span>
              <span className="text-xl sm:text-2xl font-mono font-black text-emerald-300">R$ {calcularTotalContabil().toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col flex-1 min-h-0">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
              <p className="text-xs font-bold text-slate-300 uppercase">Matriz de IDs (1 a 2000)</p>
              <select value={filtroDashboard} onChange={(e) => setFiltroDashboard(e.target.value)} className="p-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-200 outline-none focus:ring-2 focus:ring-cyan-500/40 transition">
                <option value="todos">Mostrar Primeiros 150 IDs</option>
                <option value="comEstoque">Apenas com Estoque Ativo</option>
              </select>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[500px] border border-slate-950 rounded-xl bg-slate-950/50 p-2 space-y-1">
              <div className="grid grid-cols-3 bg-slate-950 p-2.5 rounded-lg text-[10px] font-bold uppercase text-slate-500 tracking-wider sticky top-0 z-10">
                <div>ID Único</div>
                <div>Quantidade Atual</div>
                <div className="text-right">Ação Direta</div>
              </div>

              {Array.from({ length: 2000 }, (_, index) => {
                const idAtual = index + 1;
                const estoqueQtd = estoqueCompleto[idAtual] || 0;

                if (filtroDashboard === "comEstoque" && estoqueQtd === 0) return null;
                if (filtroDashboard === "todos" && idAtual > 150) return null;

                return (
                  <div key={idAtual} className="grid grid-cols-3 items-center bg-slate-900/60 p-2 rounded-lg border border-slate-800/40 hover:border-slate-700/60 transition gap-2">
                    <div className="text-xs font-mono font-bold text-cyan-500">ID #{idAtual}</div>
                    <div>
                      <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${estoqueQtd > 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                        {String(estoqueQtd).padStart(4, '0')} Unid.
                      </span>
                    </div>
                    <div className="text-right">
                      <input
                        type="number"
                        min="0"
                        max="9999"
                        placeholder="0000"
                        value={estoqueCompleto[idAtual] !== undefined ? estoqueCompleto[idAtual] : ""}
                        onChange={(e) => handleAlterarEstoqueDashboard(idAtual, e.target.value)}
                        className="w-20 p-1 bg-slate-950 border border-slate-700 rounded text-center text-xs text-orange-400 font-mono font-bold inline-block outline-none focus:ring-2 focus:ring-orange-500/40 transition"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CADASTRO/LOGIN DO GOOGLE */}
      {mostrarCadastroModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 rounded-3xl max-w-sm w-full p-8 text-center space-y-6 shadow-2xl">
            <div className="space-y-2">
              <div className="w-16 h-16 bg-orange-500/10 text-orange-400 rounded-2xl flex items-center justify-center mx-auto text-3xl border border-orange-500/20">🛍️</div>
              <h2 className="text-xl font-black text-gray-100 tracking-tight">Falta muito pouco!</h2>
              <p className="text-xs text-slate-400 leading-relaxed">Faça um cadastro rápido para poder ver os detalhes dos produtos e enviar seus pedidos diretamente.</p>
            </div>
            <button
              onClick={handleFazerLoginGoogle}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-100 text-gray-900 font-bold py-3.5 px-4 rounded-xl shadow-lg transition-all duration-200 transform hover:scale-[1.02] active:scale-95 text-sm"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#3b4ef2" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.53-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-8.77z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.11 0-5.74-2.11-6.68-4.96H1.21v3.15C3.18 21.88 7.31 24 12 24z"/>
                <path fill="#FBBC05" d="M5.32 14.24A7.16 7.16 0 0 1 4.9 12c0-.79.13-1.57.38-2.34V6.51H1.21A11.94 11.94 0 0 0 0 12c0 1.92.45 3.74 1.21 5.49l4.11-3.25z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.18 2.12 1.21 5.49l4.11 3.25c.94-2.85 3.57-4.96 6.68-4.96z"/>
              </svg>
              Entrar com o Google
            </button>
            <button onClick={() => setMostrarCadastroModal(false)} className="text-xs text-slate-500 hover:text-slate-400 transition underline">Voltar para a vitrine</button>
          </div>
        </div>
      )}

      {/* MODAL DE COMPRA / NOTA DO PEDIDO */}
      {modalProduto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full overflow-hidden p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-800/60 pb-2">
              <h2 className="text-lg font-black text-orange-400 uppercase tracking-tight">{modalProduto.titulo}</h2>
              <button onClick={() => setModalProduto(null)} className="text-gray-400 hover:text-white font-bold transition">✕</button>
            </div>

            {etapaCompra === 'detalhes' ? (
              <>
                <div className="w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                  <ImagemAjustada src={modalProduto.imagemUrl} alt={modalProduto.titulo} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Descrição do item</p>
                  <p className="text-sm text-slate-300 leading-relaxed bg-slate-950/40 p-3 rounded-xl border border-slate-800/40">{modalProduto.descricao || "Sem descrição disponível para este produto."}</p>
                </div>

                <div className="flex items-center justify-between bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-xs font-bold uppercase text-slate-300">Quantidade de Compra</span>
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={quantidadeCompra}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 1;
                      setQuantidadeCompra(val > 999 ? 999 : val);
                    }}
                    className="w-16 p-1 text-center bg-slate-900 border border-slate-700 rounded-lg text-sm font-mono font-bold text-orange-400 outline-none focus:ring-2 focus:ring-orange-500/40 transition"
                  />
                </div>

                <div className="flex justify-between items-center pt-2 bg-slate-950/30 p-3 rounded-xl border border-slate-800/30">
                  <p className="text-xs font-bold text-slate-400 uppercase">Preço Total</p>
                  <p className="text-2xl font-mono font-black text-orange-400">
                    R$ {(parseFloat(modalProduto.valor.replace(',', '.')) * quantidadeCompra).toFixed(2)}
                  </p>
                </div>
                <button onClick={() => setEtapaCompra('checkout')} className="w-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 transition-all duration-200 hover:scale-[1.01] active:scale-95 py-3 rounded-xl font-bold uppercase text-sm text-white shadow-lg shadow-orange-500/10">🛍️ Preencher Dados de Entrega</button>
              </>
            ) : (
              <div className="space-y-4">
                <p className="text-xs font-bold text-orange-400 uppercase tracking-wider">📝 Nota de Entrega</p>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400 uppercase">Seu Nome (Puxado do Google)</label>
                  <input type="text" value={usuarioAtual?.nome || ''} disabled className="w-full p-2.5 bg-slate-950/50 border border-slate-800 rounded-xl text-xs text-slate-400 cursor-not-allowed font-medium" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">Endereço de Entrega *</label>
                    <input type="text" placeholder="Rua, Av..." value={formCheckout.endereco} onChange={(e) => setFormCheckout({...formCheckout, endereco: e.target.value})} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 transition" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">Nº Casa *</label>
                    <input type="text" placeholder="123" value={formCheckout.numeroCasa} onChange={(e) => setFormCheckout({...formCheckout, numeroCasa: e.target.value})} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-100 outline-none focus:ring-2 focus:ring-orange-500/40 transition" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">Horário ideal para entrega</label>
                  <div className="flex items-center gap-2">
                    <input type="time" value={formCheckout.horaDe} onChange={(e) => setFormCheckout({...formCheckout, horaDe: e.target.value})} className="flex-1 p-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-100 text-center outline-none focus:ring-2 focus:ring-orange-500/40 transition" />
                    <span className="text-xs text-slate-500">Até às</span>
                    <input type="time" value={formCheckout.horaAte} onChange={(e) => setFormCheckout({...formCheckout, horaAte: e.target.value})} className="flex-1 p-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-100 text-center outline-none focus:ring-2 focus:ring-orange-500/40 transition" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 uppercase">Seu número de WhatsApp *</label>
                  <input type="tel" placeholder="(00) 00000-0000" value={formCheckout.whatsappCliente} onChange={(e) => setFormCheckout({...formCheckout, whatsappCliente: e.target.value})} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-gray-100 font-mono outline-none focus:ring-2 focus:ring-orange-500/40 transition" />
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={() => setEtapaCompra('detalhes')} disabled={enviandoPedido} className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold uppercase px-4 rounded-xl transition text-slate-300 border border-slate-700/60">Voltar</button>
                  <button onClick={handleEnviarPedidoWhatsApp} disabled={enviandoPedido} className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition py-3 rounded-xl font-bold uppercase text-xs text-white shadow-lg shadow-emerald-600/10 flex items-center justify-center gap-2">
                    {enviandoPedido ? <><Spinner /> Processando...</> : "💬 Enviar Cupom via WhatsApp"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}