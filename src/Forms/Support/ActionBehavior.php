<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Forms\Support;

use Closure;
use Filament\Actions\Action;
use Filament\Forms\Components\Repeater;
use ReflectionClass;
use ReflectionFunction;
use ReflectionProperty;

/**
 * Tells a structural repeater action that still does exactly what stock
 * defines from one a developer changed the BEHAVIOUR of.
 *
 * Presentation (label, icon, color, size, tooltip, `visible()`, extra
 * attributes) is free to change: the browser replays the same markup. What
 * sends an action back to the Livewire path is anything that has to run on
 * the server or open UI the browser cannot: a replaced `action()`, lifecycle
 * hooks, a confirmation, a modal or form, a URL, a dispatched event, a custom
 * Alpine handler — and `disabled()`, whose state the browser would overwrite
 * when it recomputes the first / last move buttons.
 *
 * Presentation closures are the one exception, and only for cloning: a
 * browser clone copies the BLANK template's header, so a header action whose
 * presentation may read the row (`visible(fn)`, `label(fn)`, …) would show
 * the blank row's version on the copy. `hasStateDependentPresentation()`
 * tells `CloneSafety` to send that clone to the server instead. The action
 * itself still runs in the browser on the rows the server rendered.
 */
final class ActionBehavior
{
    /**
     * Server-side hooks an action runs around its `action()` callback.
     */
    private const HOOK_PROPERTIES = [
        'before',
        'after',
        'beforeFormFilled',
        'afterFormFilled',
        'beforeFormValidated',
        'afterFormValidated',
        'schema',
    ];

    /**
     * Configuration that reaches an action's trigger markup — the header
     * button a browser clone copies from the blank template. A closure of
     * the app's own on any of these may be evaluated against the row (its
     * state, its key in `$arguments`), so the blank row's button is not
     * necessarily the source row's.
     */
    private const PRESENTATION_PROPERTIES = [
        'alpineClickHandler',
        'authorization',
        'authorizationMessage',
        'badge',
        'badgeColor',
        'badgeTooltip',
        'color',
        'defaultColor',
        'defaultSize',
        'defaultView',
        'extraAttributes',
        'groupedIcon',
        'hasAuthorizationTooltip',
        'icon',
        'iconPosition',
        'iconSize',
        'isDisabled',
        'isHidden',
        'isLabelHidden',
        'isOutlined',
        'isVisible',
        'keyBindings',
        'label',
        'labeledFromBreakpoint',
        'shouldOpenUrlInNewTab',
        'size',
        'tooltip',
        'url',
        'viewData',
    ];

    /**
     * The trigger views Filament itself renders from the presentation
     * properties above. Any other view is the app's own Blade, rendered for
     * the blank row in the template, and may read the row it was given.
     */
    private const STOCK_VIEWS = [
        Action::BADGE_VIEW,
        Action::BUTTON_VIEW,
        Action::GROUPED_VIEW,
        Action::ICON_BUTTON_VIEW,
        Action::LINK_VIEW,
    ];

    public static function isPristine(Action $action, bool $expectsLivewireClickHandler = true): bool
    {
        if (! self::hasStockActionFunction($action)) {
            return false;
        }

        foreach (self::HOOK_PROPERTIES as $property) {
            $value = self::readProperty($action, $property);

            if (($value !== null) && (! self::isGloballyConfigured($property, $value))) {
                return false;
            }
        }

        if ($action->isLivewireClickHandlerEnabled() !== $expectsLivewireClickHandler) {
            return false;
        }

        // `disabled()` is not presentation here: the browser recomputes a
        // structural button's disabled state (first / last for the moves)
        // and would overwrite a condition the app set.
        if (self::readProperty($action, 'isDisabled') !== false) {
            return false;
        }

        return ! (
            $action->isConfirmationRequired()
            || $action->shouldOpenModal()
            || filled($action->getUrl())
            || filled($action->getLivewireEventClickHandler())
            || filled($action->getCustomAlpineClickHandler())
        );
    }

    /**
     * Whether this action's header markup may depend on the row it sits in:
     * an app closure in its presentation, or a custom trigger view. Stock's
     * own closures (the `visible(fn)` that follows `isDeletable()`, the
     * `extraAttributes(fn)` that names the item for screen readers) and a
     * presentation closure every action in the panel carries (a plugin's
     * `Action::configureUsing()`) are what stock means here, not a
     * per-row condition — the same exemption `isPristine()` gives hooks.
     */
    public static function hasStateDependentPresentation(Action $action): bool
    {
        $baseline = self::baseline();

        $view = self::readProperty($action, 'view');

        if (is_string($view)
            && (! in_array($view, self::STOCK_VIEWS, strict: true))
            && ($view !== self::readProperty($baseline, 'view'))) {
            return true;
        }

        foreach (self::PRESENTATION_PROPERTIES as $property) {
            // A property Filament renamed or removed cannot be read, so
            // nothing is known about that part of the header: the clone goes
            // to the server, which is slower and always right. Reading it as
            // "no closure" would bring the blank header back in silence, in
            // an app that updates Filament before this package.
            if (! (new ReflectionClass($action))->hasProperty($property)) {
                return true;
            }

            foreach (self::closuresIn(self::readProperty($action, $property)) as $closure) {
                if (self::isAppClosure($closure) && (! self::isGloballyConfigured($property, $closure, $baseline))) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Stock defines every structural action's callback inline in
     * `Repeater.php`; a callback declared anywhere else was replaced.
     */
    private static function hasStockActionFunction(Action $action): bool
    {
        $function = $action->getActionFunction();

        if (! $function instanceof Closure) {
            return false;
        }

        return (new ReflectionFunction($function))->getFileName()
            === (new ReflectionClass(Repeater::class))->getFileName();
    }

    /**
     * A closure the app wrote, wherever it is hiding: declared outside
     * Filament's packages, or captured by a Filament wrapper closure (a
     * merged `extraAttributes()`, say) in its used variables.
     */
    private static function isAppClosure(Closure $closure, int $depth = 0): bool
    {
        if (! Renderability::isFilamentClosure($closure)) {
            return true;
        }

        if ($depth >= 3) {
            return false;
        }

        foreach (self::capturedClosures($closure) as $captured) {
            if (self::isAppClosure($captured, $depth + 1)) {
                return true;
            }
        }

        return false;
    }

    /**
     * A hook or presentation closure every action in the panel carries
     * (another plugin's `Action::configureUsing()`, e.g. one setting its
     * tenant context) is part of what "stock" means in this app, not a
     * change made to this repeater's action: it is matched by the source of
     * a freshly configured action's closure, since closures are new objects
     * on every construction. The closures it captures count too, so an
     * app closure wrapped by Filament is not mistaken for the global one
     * just because both wrappers share a line.
     */
    private static function isGloballyConfigured(string $property, mixed $value, ?Action $baseline = null): bool
    {
        if (! $value instanceof Closure) {
            return false;
        }

        $signature = self::signatureOf($value);

        foreach (self::closuresIn(self::readProperty($baseline ?? self::baseline(), $property)) as $candidate) {
            if (self::signatureOf($candidate) === $signature) {
                return true;
            }
        }

        return false;
    }

    /**
     * An action carrying nothing but the global configuration. Made afresh on
     * every ask, never cached: a panel's plugins register theirs when the panel
     * boots, and a baseline built before that would miss them.
     */
    private static function baseline(): Action
    {
        return Action::make('villament-baseline');
    }

    private static function signatureOf(Closure $closure, int $depth = 0): string
    {
        $signature = self::sourceOf($closure);

        if ($depth >= 3) {
            return $signature;
        }

        $captured = array_map(
            fn (Closure $captured): string => self::signatureOf($captured, $depth + 1),
            self::capturedClosures($closure),
        );

        sort($captured);

        return $signature.'('.implode(',', $captured).')';
    }

    /**
     * The closures `$closure` captured, at any depth of its used variables.
     *
     * @return list<Closure>
     */
    private static function capturedClosures(Closure $closure): array
    {
        return self::closuresIn((new ReflectionFunction($closure))->getClosureUsedVariables());
    }

    /**
     * Every closure in `$value`, descending into arrays (`extraAttributes`
     * is a list of attribute arrays and closures).
     *
     * @return list<Closure>
     */
    private static function closuresIn(mixed $value): array
    {
        if ($value instanceof Closure) {
            return [$value];
        }

        if (! is_array($value)) {
            return [];
        }

        $closures = [];

        foreach ($value as $candidate) {
            $closures = [...$closures, ...self::closuresIn($candidate)];
        }

        return $closures;
    }

    private static function sourceOf(Closure $closure): string
    {
        $function = new ReflectionFunction($closure);

        return $function->getFileName().':'.$function->getStartLine();
    }

    private static function readProperty(Action $action, string $property): mixed
    {
        if (! property_exists($action, $property)) {
            return null;
        }

        $reflection = new ReflectionProperty($action, $property);

        return $reflection->isInitialized($action) ? $reflection->getValue($action) : null;
    }
}
