<?php

declare(strict_types=1);

use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Pages\BuilderRepeaterPage;

use function Pest\Livewire\livewire;

require_once __DIR__.'/helpers.php';

/*
 * `ClientRepeater` shares what it learns about its definition (which fields
 * the browser renders, whether a clone is safe, whether it has hydration
 * hooks) between every instance of that definition in one render. Two
 * DIFFERENT definitions must never share it, even where their state paths
 * look the same once item keys are factored out.
 */

beforeEach(function (): void {
    $this->actingAs(User::factory()->create());
});

/**
 * The template meta of the repeater in the Builder item of block `$type`.
 *
 * @param  array<string, array{type: string}>  $blocks
 * @return array<string, mixed>|null
 */
function blockRepeaterMeta(string $html, array $blocks, string $type): ?array
{
    $key = array_search($type, array_column($blocks, 'type', null), strict: true);

    return templateMeta($html, 'blocks.'.array_keys($blocks)[$key].'.data.items');
}

it('classifies each Builder block\'s repeater by its own definition', function (): void {
    $component = livewire(BuilderRepeaterPage::class);
    $html = $component->html();
    $blocks = $component->get('data.blocks');

    $plain = blockRepeaterMeta($html, $blocks, 'plain');
    $searchable = blockRepeaterMeta($html, $blocks, 'searchable');

    // The plain block's item is fully client-renderable; the searchable
    // block's carries a server unit, so it is not client-rendered by
    // default. Before the fix the second block inherited the first one's
    // classification.
    expect($plain['rendering'])->not->toBeNull()
        ->and(array_column($plain['rendering']['fields'], 'key'))->toBe(['name'])
        ->and($searchable['rendering'])->toBeNull();
});

it('classifies them the same way whichever block renders first', function (): void {
    $component = livewire(BuilderRepeaterPage::class);
    $blocks = $component->get('data.blocks');

    $html = $component->set('data.blocks', array_reverse($blocks, preserve_keys: true))->html();

    expect(blockRepeaterMeta($html, $blocks, 'plain')['rendering'])->not->toBeNull()
        ->and(blockRepeaterMeta($html, $blocks, 'searchable')['rendering'])->toBeNull();
});
