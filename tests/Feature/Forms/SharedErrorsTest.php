<?php

declare(strict_types=1);

use Illuminate\Support\ViewErrorBag;
use Zvizvi\Villament\Forms\ClientRepeater;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Pages\RepeaterFormPage;

use function Pest\Livewire\livewire;

/*
 * The template's invalid variants are rendered with a borrowed `$errors`.
 * Whatever the views had shared before must be exactly what they have after.
 */

beforeEach(function (): void {
    $this->actingAs(User::factory()->create());
});

function clientFlatRepeater(): ClientRepeater
{
    $repeater = livewire(RepeaterFormPage::class)->instance()->form->getComponent(
        fn ($component): bool => ($component instanceof ClientRepeater) && ($component->getName() === 'client_flat'),
    );

    expect($repeater)->toBeInstanceOf(ClientRepeater::class);

    return $repeater;
}

it('leaves $errors unshared when nothing had shared it, as outside the web middleware', function (): void {
    $repeater = clientFlatRepeater();

    (function (): void {
        unset($this->shared['errors']);
    })->call(view());

    $html = $repeater->toHtml();

    // The template did render its invalid variants…
    expect($html)->toContain(ClientRepeater::ERROR_SENTINEL)
        // …and left nothing behind: no `$errors` of `null`.
        ->and(array_key_exists('errors', view()->getShared()))->toBeFalse();
});

it('puts back the very $errors that was shared before', function (): void {
    $repeater = clientFlatRepeater();
    $errors = new ViewErrorBag;

    view()->share('errors', $errors);

    $repeater->toHtml();

    expect(view()->shared('errors'))->toBe($errors);
});
