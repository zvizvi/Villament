<?php

declare(strict_types=1);

use Zvizvi\Villament\Tests\Fixtures\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\get;
use function Pest\Laravel\getJson;

/**
 * `deferLoading()` / `lazyLoaded()`: the page is sent without the first page
 * of records, so the query runs after the page is on screen, as in stock
 * (`wire:init="loadTable"`). The island asks the data endpoint for it.
 */
/**
 * @return array<string, mixed>
 */
function lazyIslandConfig(string $url): array
{
    $html = get($url)->assertOk()->getContent();
    preg_match('/<script type="application\/json" data-villament-config>(.*?)<\/script>/s', $html, $matches);

    return json_decode(html_entity_decode($matches[1]), true, flags: JSON_THROW_ON_ERROR);
}

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
});

it('sends a lazily loaded table without its first page', function (): void {
    User::factory()->count(3)->create();

    $config = lazyIslandConfig('/admin/users/lazy');

    expect($config['initialData'])->toBeNull()
        ->and($config['isReordering'])->toBeFalse();
});

it('serves the first page of a lazily loaded table from the endpoint', function (): void {
    User::factory()->count(3)->create();

    $config = lazyIslandConfig('/admin/users/lazy');

    expect(getJson($config['endpoint'])->assertOk()->json('meta.total'))->toBe(4);
});

it('still inlines the first page of a table that is not lazily loaded', function (): void {
    User::factory()->count(3)->create();

    expect(lazyIslandConfig('/admin/users/vue')['initialData']['records'])->toHaveCount(4);
});
