<?php

declare(strict_types=1);

use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;

use function Pest\Laravel\actingAs;
use function Pest\Livewire\livewire;

/**
 * The island's config is rendered under `wire:ignore`, keyed by its schema
 * version. A Livewire commit that leaves the table as it was keeps the
 * mounted island and throws the new config away, so the browser names its
 * mounted islands on every Livewire request (`X-Villament-Islands`) and the
 * server leaves the first page out of a config nobody will read.
 */
beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
    User::factory()->count(2)->create();

    $this->listPage = livewire(VueListUsers::class)->instance();
    $this->loaded = $this->listPage->getVillamentTableConfig();
    $this->pair = $this->listPage->getId().':'.$this->loaded['schemaVersion'];
});

/**
 * @return array<string, mixed> The config a request with these headers gets.
 */
function handshakeConfig(object $test, ?string $islands, bool $livewire = true): array
{
    if ($livewire) {
        request()->headers->set('X-Livewire', 'true');
    }

    if ($islands !== null) {
        request()->headers->set('X-Villament-Islands', $islands);
    }

    return $test->listPage->getVillamentTableConfig();
}

it('inlines the first page on a page load', function (): void {
    expect($this->loaded['initialData']['records'])->toHaveCount(3);
});

it('leaves the first page out for an island mounted with this schema', function (): void {
    $config = handshakeConfig($this, 'elsewhere:'.str_repeat('0', 64).','.$this->pair);

    // The rest of the config is still rendered: the morph reads its key.
    expect($config['initialData'])->toBeNull()
        ->and($config['schemaVersion'])->toBe($this->loaded['schemaVersion'])
        ->and($config['schema'])->toEqual($this->loaded['schema'])
        ->and($config['state'])->toEqual($this->loaded['state']);
});

it('inlines the first page whenever the browser does not name this very island', function (?string $islands, bool $livewire): void {
    $islands = ($islands === null) ? null : str_replace(
        ['{id}', '{version}'],
        [$this->listPage->getId(), $this->loaded['schemaVersion']],
        $islands,
    );

    expect(handshakeConfig($this, $islands, $livewire)['initialData']['records'])->toHaveCount(3);
})->with([
    'no header' => [null, true],
    'an empty header' => ['', true],
    'another schema: the island is about to be replaced' => ['{id}:'.str_repeat('f', 64), true],
    'another island with this schema' => ['other-component:{version}', true],
    'a pair this one is only part of' => ['x{id}:{version}x', true],
    'the pair, on a page load' => ['{id}:{version}', false],
]);
