import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";

export async function POST(request) {
  // 🔍 Diagnóstico de Variáveis de Ambiente (Aparece no Terminal do VS Code)
  console.log("=== VERIFICANDO DIRETÓRIO RAIZ E CHAVES ===");
  console.log("R2_ACCOUNT_ID cadastrado?:", process.env.R2_ACCOUNT_ID ? "✅ SIM" : "❌ VAZIO");
  console.log("R2_ACCESS_KEY_ID cadastrado?:", process.env.R2_ACCESS_KEY_ID ? "✅ SIM" : "❌ VAZIO");
  console.log("R2_SECRET_ACCESS_KEY cadastrado?:", process.env.R2_SECRET_ACCESS_KEY ? "✅ SIM" : "❌ VAZIO");
  console.log("R2_BUCKET_NAME cadastrado?:", process.env.R2_BUCKET_NAME ? "✅ SIM" : "❌ VAZIO");
  console.log("R2_PUBLIC_URL cadastrado?:", process.env.R2_PUBLIC_URL ? "✅ SIM" : "❌ VAZIO");
  console.log("==========================================");

  try {
    // 🛡️ Validação interna para evitar travamentos por falta de chaves
    if (!process.env.R2_ACCOUNT_ID || !process.env.R2_BUCKET_NAME) {
      return NextResponse.json(
        { error: "Configurações do R2 ausentes no servidor local. Olhe o terminal!" },
        { status: 500 }
      );
    }

    // Criamos o cliente S3 dentro da função para garantir que as variáveis já existam
    const r2 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });

    const formData = await request.formData();
    const file = formData.get("file");
    const id = formData.get("id");

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    if (!id) {
      return NextResponse.json({ error: "ID do produto não foi enviado." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Chave FIXA baseada no ID do produto (sem extensão, sem timestamp).
    // Assim, toda vez que esse mesmo ID enviar uma nova imagem, o R2 SOBRESCREVE
    // o objeto anterior em vez de criar um arquivo novo. Se o ID ainda não tiver
    // imagem, o PutObject simplesmente cria o objeto pela primeira vez.
    const fileKey = `produtos/${id}`;

    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: fileKey,
      Body: buffer,
      ContentType: file.type,
    });

    await r2.send(command);

    // URL final sempre igual pro mesmo ID — o navegador pode cachear a imagem antiga,
    // então o front-end deve acrescentar um "?v=timestamp" pra forçar atualização visual.
    const fileUrl = `${process.env.R2_PUBLIC_URL}/${fileKey}`;

    return NextResponse.json({ success: true, url: fileUrl });
  } catch (error) {
    console.error("Erro real interno do R2:", error);
    return NextResponse.json({ error: `Falha ao enviar arquivo para o R2: ${error.message}` }, { status: 500 });
  }
}