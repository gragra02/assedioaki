<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método não permitido.']);
    exit;
}

$rawBody = file_get_contents('php://input');
$data = json_decode($rawBody ?: '', true);

if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Dados inválidos.']);
    exit;
}

// Honeypot anti-spam check
if (!empty($data['website'])) {
    echo json_encode(['ok' => true]);
    exit;
}

$cleanHeader = static function (string $value, int $maxLen = 150): string {
    $stripped = str_replace(["\r", "\n", "\0", "%0a", "%0d", "%0A", "%0D"], ' ', trim($value));
    return mb_substr($stripped, 0, $maxLen, 'UTF-8');
};

$name = $cleanHeader((string)($data['name'] ?? ''), 120);
$replyEmail = $cleanHeader((string)($data['email'] ?? ''), 150);
$subjectRaw = $cleanHeader((string)($data['subject'] ?? 'Contato pelo site Assédio Aki'), 160);
$message = trim((string)($data['message'] ?? ''));
$message = mb_substr($message, 0, 5000, 'UTF-8');

if ($name === '' || $message === '' || !filter_var($replyEmail, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Preencha nome, e-mail válido e mensagem.']);
    exit;
}

$to = 'ouvidoria@assedioaki.com.br';
$fromAddress = 'ouvidoria@assedioaki.com.br';
$encodedFromName = '=?UTF-8?B?' . base64_encode('Assédio Aki (Site)') . '?=';
$encodedSubject = '=?UTF-8?B?' . base64_encode('[Assédio Aki] ' . $subjectRaw) . '?=';

$dateBr = (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('d/m/Y H:i');

$bodyLines = [
    "Nova mensagem enviada pelo site Assédio Aki",
    "--------------------------------------------------",
    "Data/Hora: {$dateBr} (Horário de Brasília)",
    "Nome / Organização: {$name}",
    "E-mail para retorno: {$replyEmail}",
    "Assunto: {$subjectRaw}",
    "--------------------------------------------------",
    "",
    $message,
    "",
    "--------------------------------------------------",
    "Para responder, basta clicar em Responder no seu leitor de e-mail."
];
$body = implode("\r\n", $bodyLines);

$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    "From: {$encodedFromName} <{$fromAddress}>",
    "Reply-To: {$replyEmail}",
    'X-Mailer: AssedioAki-Mailer/1.0'
];

$sent = @mail($to, $encodedSubject, $body, implode("\r\n", $headers), "-f {$fromAddress}");
if (!$sent) {
    // Fallback without -f flag on hosts that restrict envelope sender overrides
    $sent = @mail($to, $encodedSubject, $body, implode("\r\n", $headers));
}

if ($sent) {
    echo json_encode(['ok' => true]);
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Não foi possível enviar pelo servidor no momento.']);
}
