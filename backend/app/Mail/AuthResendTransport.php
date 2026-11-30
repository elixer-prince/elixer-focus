<?php

namespace App\Mail;

use Illuminate\Mail\Transport\ResendTransport;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\Message;
use Symfony\Component\Mime\MessageConverter;
use Throwable;

class AuthResendTransport extends ResendTransport
{
    protected function doSend(SentMessage $message): void
    {
        $email = MessageConverter::toEmail($message->getOriginalMessage());
        $envelope = $message->getEnvelope();
        $headers = [];
        $idempotencyKey = null;
        $headersToBypass = ['from', 'to', 'cc', 'bcc', 'reply-to', 'sender', 'subject', 'content-type'];

        foreach ($email->getHeaders()->all() as $name => $header) {
            if (strtolower($name) === 'idempotency-key') {
                $idempotencyKey = $header->getBodyAsString();

                continue;
            }

            if (! in_array($name, $headersToBypass, true)) {
                $headers[$header->getName()] = $header->getBodyAsString();
            }
        }

        try {
            $result = $this->resend->emails->send([
                'from' => $envelope->getSender()->toString(),
                'to' => $this->stringifyAddresses($this->getRecipients($email, $envelope)),
                'cc' => $this->stringifyAddresses($email->getCc()),
                'bcc' => $this->stringifyAddresses($email->getBcc()),
                'reply_to' => $this->stringifyAddresses($email->getReplyTo()),
                'headers' => $headers,
                'subject' => $email->getSubject(),
                'html' => $email->getHtmlBody(),
                'text' => $email->getTextBody(),
                'attachments' => $this->attachments($email),
            ], $idempotencyKey === null ? [] : ['idempotency_key' => $idempotencyKey]);
        } catch (Throwable $exception) {
            $code = method_exists($exception, 'getErrorCode')
                ? (int) $exception->getErrorCode()
                : (int) $exception->getCode();

            throw new TransportException(
                'Authentication email delivery failed.',
                $code,
            );
        }

        if (isset($result->statusCode) && $result->statusCode !== Response::HTTP_OK) {
            throw new TransportException('Authentication email delivery failed.', (int) $result->statusCode);
        }

        $messageId = $result->id;
        $message->setMessageId($messageId);

        if ($message->getOriginalMessage() instanceof Message) {
            $message->getOriginalMessage()->getHeaders()->addHeader('X-Resend-Email-ID', $messageId);
        }
    }

    private function attachments(Email $email): array
    {
        $attachments = [];

        foreach ($email->getAttachments() as $attachment) {
            $attachmentHeaders = $attachment->getPreparedHeaders();
            $contentType = $attachmentHeaders->get('Content-Type')->getBody();
            $disposition = $attachmentHeaders->getHeaderBody('Content-Disposition');
            $filename = $attachmentHeaders->getHeaderParameter('Content-Disposition', 'filename');
            $content = $contentType === 'text/calendar'
                ? $attachment->getBody()
                : str_replace("\r\n", '', $attachment->bodyToString());

            $item = [
                'content_type' => $contentType,
                'content' => $content,
                'filename' => $filename,
            ];

            if ($disposition === 'inline') {
                $item['content_id'] = $attachment->hasContentId()
                    ? $attachment->getContentId()
                    : $filename;
            }

            $attachments[] = $item;
        }

        return $attachments;
    }
}
