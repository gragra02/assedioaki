<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método não permitido.']);
    exit;
}

// Conferência de origem: em produção aceita apenas assedioaki.com.br e www.assedioaki.com.br
$allowedOrigins = [
    'https://assedioaki.com.br',
    'https://www.assedioaki.com.br',
];
$serverHost = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
if (preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $serverHost)) {
    $allowedOrigins[] = 'http://localhost:3000';
    $allowedOrigins[] = 'http://127.0.0.1:3000';
}

$originHeader = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
$refererHeader = trim((string)($_SERVER['HTTP_REFERER'] ?? ''));
$requestOrigin = '';
if ($originHeader !== '') {
    $requestOrigin = rtrim(strtolower($originHeader), '/');
} elseif ($refererHeader !== '') {
    $parts = parse_url($refererHeader);
    if (is_array($parts) && !empty($parts['scheme']) && !empty($parts['host'])) {
        $port = !empty($parts['port']) ? ':' . $parts['port'] : '';
        $requestOrigin = strtolower($parts['scheme'] . '://' . $parts['host'] . $port);
    }
}

if ($requestOrigin === '' || !in_array($requestOrigin, $allowedOrigins, true)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Origem da requisição não autorizada.']);
    exit;
}

// Limite de envios por IP (máx. 3 a cada 10 minutos e 10 a cada 24 horas)
$clientIp = trim((string)($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
if ($clientIp === '' && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
    $clientIp = trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
}
if ($clientIp === '') {
    $clientIp = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

$rateDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'assedioaki_mail_limits';
if (!is_dir($rateDir)) {
    @mkdir($rateDir, 0700, true);
}
$rateFile = $rateDir . DIRECTORY_SEPARATOR . hash('sha256', $clientIp) . '.json';
$now = time();
$fh = @fopen($rateFile, 'c+');
if ($fh !== false) {
    flock($fh, LOCK_EX);
    $rawRate = stream_get_contents($fh);
    $timestamps = json_decode($rawRate ?: '[]', true);
    if (!is_array($timestamps)) {
        $timestamps = [];
    }
    $timestamps = array_values(array_filter(
        $timestamps,
        static fn ($ts): bool => is_int($ts) && $ts > ($now - 86400)
    ));
    $recentWindow = array_filter(
        $timestamps,
        static fn (int $ts): bool => $ts > ($now - 600)
    );
    if (count($recentWindow) >= 3 || count($timestamps) >= 10) {
        flock($fh, LOCK_UN);
        fclose($fh);
        http_response_code(429);
        echo json_encode(['ok' => false, 'error' => 'Muitas mensagens enviadas em pouco tempo. Aguarde alguns minutos e tente novamente.']);
        exit;
    }
    $timestamps[] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($timestamps));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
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
